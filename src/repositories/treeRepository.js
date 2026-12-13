const fs = require('fs');
const path = require('path');
const os = require('os');

const SEED_FILE = path.join(process.cwd(), 'data', 'trees.json');
const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.NETLIFY ||
  process.cwd().startsWith('/var/task')
);

const DATA_FILE = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'trees.json')
  : SEED_FILE;

function normalizeTreeRecord(item, fallbackSeq = 0) {
  if (!item || typeof item !== 'object') return null;
  const seq = Number(item.sequence) || parseTreeNumber(item.id || item.treeId) || fallbackSeq;
  const id = item.id || item.treeId || (seq > 0 ? formatTreeId(seq) : '');
  return {
    name: '',
    species: item.species || item.treeSpecies || '',
    location: item.location || '',
    caretaker: item.caretaker || '',
    status: item.status || 'reported_alive',
    ...item,
    id,
    treeId: item.treeId || id,
    name: typeof item.name === 'string' ? item.name : (item.species || item.treeSpecies || '')
  };
}

function ensureDataFile() {
  if (!fs.existsSync(DATA_FILE)) {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let seedContent = '[]';
    if (fs.existsSync(SEED_FILE)) {
      const rawSeed = fs.readFileSync(SEED_FILE, 'utf8').trim();
      if (rawSeed) {
        try {
          const parsedSeed = JSON.parse(rawSeed);
          if (Array.isArray(parsedSeed)) {
            seedContent = JSON.stringify(
              parsedSeed.map((t, idx) => normalizeTreeRecord(t, idx + 1)).filter(Boolean),
              null,
              2
            );
          }
        } catch (_) {
          seedContent = '[]';
        }
      }
    }

    fs.writeFileSync(DATA_FILE, seedContent, 'utf8');
  }
}

function readAll() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, index) => normalizeTreeRecord(item, index + 1))
      .filter(Boolean);
  } catch (_) {
    return [];
  }
}

function writeAll(trees) {
  ensureDataFile();
  const safeList = Array.isArray(trees)
    ? trees.map((item, index) => normalizeTreeRecord(item, index + 1)).filter(Boolean)
    : [];
  const dir = path.dirname(DATA_FILE);
  const tempFile = path.join(dir, `trees-${process.pid}-${Date.now()}.json.tmp`);

  fs.writeFileSync(tempFile, JSON.stringify(safeList, null, 2), 'utf8');
  fs.renameSync(tempFile, DATA_FILE);
  return safeList;
}

function formatTreeId(num) {
  return `TP-${String(num).padStart(4, '0')}`;
}

function parseTreeNumber(id) {
  if (!id) return 0;
  const match = String(id).match(/(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
}

function getNextSequenceNumber(trees) {
  let maxNum = 0;
  for (const tree of trees) {
    if (!tree || typeof tree !== 'object') continue;
    const candidate = Math.max(
      parseTreeNumber(tree.id),
      parseTreeNumber(tree.treeId),
      Number(tree.sequence) || 0
    );
    if (candidate > maxNum) {
      maxNum = candidate;
    }
  }
  return maxNum + 1;
}

function findAll() {
  return readAll();
}

function findById(id) {
  if (!id) return null;
  const target = String(id).toLowerCase();
  const trees = readAll();
  return (
    trees.find(
      (tree) =>
        tree &&
        (String(tree.id || '').toLowerCase() === target ||
          String(tree.treeId || '').toLowerCase() === target)
    ) || null
  );
}

function buildRecordFromBuilder(builder, seq, trees) {
  const built = builder(seq, trees, formatTreeId(seq));
  const generatedId = formatTreeId(seq);
  return normalizeTreeRecord(
    {
      id: generatedId,
      treeId: generatedId,
      sequence: seq,
      status: 'reported_alive',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(built && typeof built === 'object' ? built : {})
    },
    seq
  );
}

function createTreeWithSequence(arg1 = {}, arg2 = 1) {
  const trees = readAll();
  let nextNum = getNextSequenceNumber(trees);
  const created = [];

  if (typeof arg1 === 'function') {
    const count = Math.max(1, parseInt(arg2, 10) || 1);
    for (let i = 0; i < count; i++) {
      const seq = nextNum++;
      const record = buildRecordFromBuilder(arg1, seq, trees);
      trees.push(record);
      created.push(record);
    }
    writeAll(trees);
    return count === 1 ? created[0] : created;
  }

  if (arg1 && typeof arg1.builder === 'function') {
    const count = Math.max(1, parseInt(arg1.count || arg2, 10) || 1);
    for (let i = 0; i < count; i++) {
      const seq = nextNum++;
      const record = buildRecordFromBuilder(arg1.builder, seq, trees);
      trees.push(record);
      created.push(record);
    }
    writeAll(trees);
    return count === 1 ? created[0] : created;
  }

  const payload = arg1 && typeof arg1 === 'object' ? arg1 : {};
  const safeCount = Math.max(1, parseInt(arg2, 10) || 1);

  for (let i = 0; i < safeCount; i++) {
    const seq = nextNum++;
    const generatedId =
      payload.id && safeCount === 1 ? payload.id : formatTreeId(seq);
    const treeRecord = normalizeTreeRecord(
      {
        ...payload,
        id: generatedId,
        treeId: generatedId,
        sequence: seq,
        status: payload.status || 'reported_alive',
        createdAt: payload.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      seq
    );
    trees.push(treeRecord);
    created.push(treeRecord);
  }

  writeAll(trees);
  return safeCount === 1 ? created[0] : created;
}

function create(newTree) {
  return createTreeWithSequence(newTree, 1);
}

function update(id, updates) {
  if (!id) return null;
  const target = String(id).toLowerCase();
  const trees = readAll();
  const index = trees.findIndex(
    (tree) =>
      tree &&
      (String(tree.id || '').toLowerCase() === target ||
        String(tree.treeId || '').toLowerCase() === target)
  );
  if (index === -1) return null;

  const updated = normalizeTreeRecord(
    {
      ...trees[index],
      ...(updates && typeof updates === 'object' ? updates : {}),
      id: trees[index].id,
      updatedAt: new Date().toISOString()
    },
    trees[index].sequence || index + 1
  );

  trees[index] = updated;
  writeAll(trees);
  return updated;
}

function save(tree) {
  if (!tree || typeof tree !== 'object') return null;
  const trees = readAll();
  const normalized = normalizeTreeRecord(tree, getNextSequenceNumber(trees));
  const index = trees.findIndex(
    (t) =>
      t &&
      String(t.id || '').toLowerCase() === String(normalized.id || '').toLowerCase()
  );
  if (index === -1) {
    trees.push(normalized);
  } else {
    trees[index] = normalized;
  }
  writeAll(trees);
  return normalized;
}

module.exports = {
  DATA_FILE,
  SEED_FILE,
  findAll,
  findById,
  create,
  createTreeWithSequence,
  update,
  save,
  saveAll: writeAll,
  writeAll,
  getAllTrees: findAll,
  getTreeById: findById,
  createTree: create,
  updateTree: update
};
