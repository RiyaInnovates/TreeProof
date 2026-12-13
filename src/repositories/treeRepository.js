const fs = require('fs');
const path = require('path');
const os = require('os');

const SEED_FILE = path.join(process.cwd(), 'data', 'trees.json');
const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.NETLIFY
);

const DATA_FILE = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'trees.json')
  : SEED_FILE;

function ensureDataFile() {
  if (!fs.existsSync(DATA_FILE)) {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const seedContent = fs.existsSync(SEED_FILE)
      ? fs.readFileSync(SEED_FILE, 'utf8')
      : '[]';

    fs.writeFileSync(DATA_FILE, seedContent, 'utf8');
  }
}

function readAll() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, 'utf8').trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function writeAll(trees) {
  ensureDataFile();
  const dir = path.dirname(DATA_FILE);
  const tempFile = path.join(dir, `trees-${process.pid}-${Date.now()}.json.tmp`);

  fs.writeFileSync(tempFile, JSON.stringify(trees, null, 2), 'utf8');
  fs.renameSync(tempFile, DATA_FILE);
  return trees;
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
    const candidate = Math.max(
      parseTreeNumber(tree && tree.id),
      parseTreeNumber(tree && tree.treeId),
      Number(tree && tree.sequence) || 0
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
  const trees = readAll();
  return (
    trees.find(
      (tree) =>
        String(tree.id).toLowerCase() === String(id).toLowerCase() ||
        String(tree.treeId || '').toLowerCase() === String(id).toLowerCase()
    ) || null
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
      const built = arg1(seq, trees, formatTreeId(seq));
      const record = {
        id: formatTreeId(seq),
        treeId: formatTreeId(seq),
        sequence: seq,
        status: 'reported_alive',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...(built && typeof built === 'object' ? built : {})
      };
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
      const built = arg1.builder(seq, trees, formatTreeId(seq));
      const record = {
        id: formatTreeId(seq),
        treeId: formatTreeId(seq),
        sequence: seq,
        status: 'reported_alive',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...(built && typeof built === 'object' ? built : {})
      };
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
    const treeRecord = {
      ...payload,
      id: generatedId,
      treeId: generatedId,
      sequence: seq,
      status: payload.status || 'reported_alive',
      createdAt: payload.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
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
  const trees = readAll();
  const index = trees.findIndex(
    (tree) =>
      String(tree.id).toLowerCase() === String(id).toLowerCase() ||
      String(tree.treeId || '').toLowerCase() === String(id).toLowerCase()
  );
  if (index === -1) return null;

  trees[index] = {
    ...trees[index],
    ...updates,
    id: trees[index].id,
    updatedAt: new Date().toISOString()
  };

  writeAll(trees);
  return trees[index];
}

function save(tree) {
  const trees = readAll();
  const index = trees.findIndex(
    (t) => String(t.id).toLowerCase() === String(tree.id).toLowerCase()
  );
  if (index === -1) {
    trees.push(tree);
  } else {
    trees[index] = tree;
  }
  writeAll(trees);
  return tree;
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
