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

function findAll() {
  return readAll();
}

function findById(id) {
  const trees = readAll();
  return trees.find((tree) => String(tree.id) === String(id)) || null;
}

function create(newTree) {
  const trees = readAll();
  trees.push(newTree);
  writeAll(trees);
  return newTree;
}

function createMany(newTrees) {
  const trees = readAll();
  trees.push(...newTrees);
  writeAll(trees);
  return newTrees;
}

function update(id, updates) {
  const trees = readAll();
  const index = trees.findIndex((tree) => String(tree.id) === String(id));
  if (index === -1) return null;

  trees[index] = {
    ...trees[index],
    ...updates,
    id: trees[index].id
  };

  writeAll(trees);
  return trees[index];
}

function save(tree) {
  const trees = readAll();
  const index = trees.findIndex((t) => String(t.id) === String(tree.id));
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
  createMany,
  update,
  save,
  saveAll: writeAll,
  writeAll,
  getAllTrees: findAll,
  getTreeById: findById,
  createTree: create,
  updateTree: update
};
