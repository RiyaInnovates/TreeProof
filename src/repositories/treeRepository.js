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

let memoryCache = null;

function formatTreeId(num) {
  return `TP-${String(num).padStart(4, '0')}`;
}

function parseTreeNumber(idOrSeq) {
  if (typeof idOrSeq === 'number' && Number.isFinite(idOrSeq)) {
    return idOrSeq;
  }
  if (!idOrSeq) return 0;
  const match = String(idOrSeq).match(/(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
}

function normalizeTreeId(idOrSeq) {
  if (!idOrSeq) return '';
  const cleaned = String(idOrSeq).trim();
  const match = cleaned.match(/^(?:tp-?)?(\d+)$/i);
  if (match) {
    return formatTreeId(parseInt(match[1], 10));
  }
  return cleaned.toUpperCase();
}

function normalizeTree(item, fallbackSeq = 1) {
  if (!item || typeof item !== 'object') return null;

  const seq =
    parseTreeNumber(item.treeId) ||
    parseTreeNumber(item.id) ||
    Number(item.sequence) ||
    fallbackSeq;

  const formattedId = formatTreeId(seq);
  const caretakerObj =
    item.caretaker && typeof item.caretaker === 'object' ? item.caretaker : {};

  return {
    ...item,
    id: formattedId,
    treeId: formattedId,
    sequence: seq,
    species: typeof item.species === 'string' ? item.species : '',
    plantationDate: item.plantationDate || '',
    location: typeof item.location === 'string' ? item.location : '',
    coordinates: item.coordinates || null,
    caretaker: {
      name: typeof caretakerObj.name === 'string' ? caretakerObj.name : '',
      contact: typeof caretakerObj.contact === 'string' ? caretakerObj.contact : ''
    },
    organisation: typeof item.organisation === 'string' ? item.organisation : '',
    status: item.status || 'reported_alive',
    nextVerificationDate:
      item.nextVerificationDate !== undefined ? item.nextVerificationDate : null,
    replacesTreeId: item.replacesTreeId ? normalizeTreeId(item.replacesTreeId) : null,
    replacedByTreeId: item.replacedByTreeId
      ? normalizeTreeId(item.replacedByTreeId)
      : null,
    createdAt: item.createdAt || new Date().toISOString(),
    timeline: Array.isArray(item.timeline) ? item.timeline : []
  };
}

function loadSeedTrees() {
  try {
    if (!fs.existsSync(SEED_FILE)) return [];
    const rawSeed = fs.readFileSync(SEED_FILE, 'utf8').trim();
    if (!rawSeed) return [];
    const parsedSeed = JSON.parse(rawSeed);
    if (!Array.isArray(parsedSeed)) return [];
    return parsedSeed
      .map((t, idx) => normalizeTree(t, idx + 1))
      .filter(Boolean);
  } catch (_) {
    return [];
  }
}

function ensureDataFile() {
  const seedTrees = loadSeedTrees();

  if (memoryCache === null) {
    memoryCache = seedTrees;
  }

  try {
    if (!fs.existsSync(DATA_FILE)) {
      const dir = path.dirname(DATA_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(seedTrees, null, 2), 'utf8');
    }
  } catch (_) {
    // Ignore filesystem errors and fall back to memoryCache
  }
}

function readAll() {
  ensureDataFile();

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8').trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const normalized = parsed
            .map((item, index) => normalizeTree(item, index + 1))
            .filter(Boolean);

          if (normalized.length > 0 || !memoryCache || memoryCache.length === 0) {
            memoryCache = normalized;
            return normalized;
          }
        }
      }
    }
  } catch (_) {
    // Fall back to memoryCache below
  }

  return Array.isArray(memoryCache) ? [...memoryCache] : [];
}

function writeAll(trees) {
  ensureDataFile();
  const normalizedList = Array.isArray(trees)
    ? trees.map((item, idx) => normalizeTree(item, idx + 1)).filter(Boolean)
    : [];

  memoryCache = normalizedList;

  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tempFile = path.join(dir, `trees-${process.pid}-${Date.now()}.json.tmp`);
    fs.writeFileSync(tempFile, JSON.stringify(normalizedList, null, 2), 'utf8');
    fs.renameSync(tempFile, DATA_FILE);
  } catch (_) {
    // Keep updated data in memoryCache even if disk/tmp write is restricted
  }

  return normalizedList;
}

function getNextSequenceNumber(trees) {
  let maxNum = 0;
  for (const tree of trees) {
    const num = Math.max(
      parseTreeNumber(tree.treeId),
      parseTreeNumber(tree.id),
      Number(tree.sequence) || 0
    );
    if (num > maxNum) {
      maxNum = num;
    }
  }
  return maxNum + 1;
}

async function findAll() {
  return readAll();
}

async function findById(treeId) {
  const normalizedTarget = normalizeTreeId(treeId);
  if (!normalizedTarget) return null;
  const trees = readAll();
  return (
    trees.find(
      (t) =>
        normalizeTreeId(t.treeId) === normalizedTarget ||
        normalizeTreeId(t.id) === normalizedTarget
    ) || null
  );
}

async function createTreeWithSequence(builderOrPayload) {
  const trees = readAll();
  const nextSeq = getNextSequenceNumber(trees);
  const nextTreeId = formatTreeId(nextSeq);

  const builtData =
    typeof builderOrPayload === 'function'
      ? builderOrPayload(nextTreeId, nextSeq, trees)
      : builderOrPayload || {};

  const record = normalizeTree(
    {
      ...builtData,
      id: nextTreeId,
      treeId: nextTreeId,
      sequence: nextSeq
    },
    nextSeq
  );

  trees.push(record);
  writeAll(trees);
  return record;
}

async function updateTreeById(treeId, updaterOrPatch) {
  const normalizedTarget = normalizeTreeId(treeId);
  const trees = readAll();
  const index = trees.findIndex(
    (t) =>
      normalizeTreeId(t.treeId) === normalizedTarget ||
      normalizeTreeId(t.id) === normalizedTarget
  );

  if (index === -1) return null;

  const current = trees[index];
  const nextRaw =
    typeof updaterOrPatch === 'function'
      ? updaterOrPatch(current)
      : { ...current, ...(updaterOrPatch || {}) };

  const updated = normalizeTree(
    {
      ...nextRaw,
      id: current.treeId,
      treeId: current.treeId,
      sequence: current.sequence
    },
    current.sequence
  );

  trees[index] = updated;
  writeAll(trees);
  return updated;
}

async function linkReplacementTrees(deadTreeId, replacementBuilder) {
  const normalizedDeadId = normalizeTreeId(deadTreeId);
  const trees = readAll();
  const deadIndex = trees.findIndex(
    (t) =>
      normalizeTreeId(t.treeId) === normalizedDeadId ||
      normalizeTreeId(t.id) === normalizedDeadId
  );

  if (deadIndex === -1) return null;

  const deadTree = trees[deadIndex];
  const nextSeq = getNextSequenceNumber(trees);
  const replacementId = formatTreeId(nextSeq);

  const builtReplacement =
    typeof replacementBuilder === 'function'
      ? replacementBuilder(replacementId, deadTree, nextSeq)
      : replacementBuilder || {};

  const replacementTree = normalizeTree(
    {
      ...builtReplacement,
      id: replacementId,
      treeId: replacementId,
      sequence: nextSeq,
      replacesTreeId: deadTree.treeId
    },
    nextSeq
  );

  const updatedDeadTree = normalizeTree(
    {
      ...deadTree,
      replacedByTreeId: replacementTree.treeId
    },
    deadTree.sequence
  );

  trees[deadIndex] = updatedDeadTree;
  trees.push(replacementTree);
  writeAll(trees);

  return {
    originalTree: updatedDeadTree,
    replacementTree
  };
}

module.exports = {
  DATA_FILE,
  SEED_FILE,
  formatTreeId,
  normalizeTreeId,
  findAll,
  findById,
  createTreeWithSequence,
  updateTreeById,
  linkReplacementTrees,
  update: updateTreeById,
  saveAll: writeAll
};
