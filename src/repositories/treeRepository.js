const fs = require('fs').promises;
const path = require('path');

const DATA_FILE = path.resolve(__dirname, '../../data/trees.json');

class TreeRepository {
  constructor(filePath = DATA_FILE) {
    this.filePath = filePath;
    this.writeQueue = Promise.resolve();
  }

  async _readStore() {
    const raw = await fs.readFile(this.filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      meta: parsed.meta || { lastSequence: 0 },
      trees: Array.isArray(parsed.trees) ? parsed.trees : []
    };
  }

  async _writeStore(store) {
    const tempPath = `${this.filePath}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(store, null, 2), 'utf8');
    await fs.rename(tempPath, this.filePath);
  }

  _enqueueWrite(task) {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  async findAll() {
    const store = await this._readStore();
    return store.trees;
  }

  async findById(treeId) {
    const store = await this._readStore();
    return store.trees.find((t) => t.treeId === treeId) || null;
  }

  async createTreeWithSequence(buildTreeFn) {
    return this._enqueueWrite(async () => {
      const store = await this._readStore();
      const nextSeq = (store.meta.lastSequence || 0) + 1;
      const treeId = `TP-${String(nextSeq).padStart(4, '0')}`;
      const tree = buildTreeFn(treeId);

      store.meta.lastSequence = nextSeq;
      store.trees.push(tree);
      await this._writeStore(store);
      return tree;
    });
  }

  async updateTreeById(treeId, updaterFn) {
    return this._enqueueWrite(async () => {
      const store = await this._readStore();
      const index = store.trees.findIndex((t) => t.treeId === treeId);
      if (index === -1) return null;

      const updated = updaterFn(store.trees[index]);
      store.trees[index] = updated;
      await this._writeStore(store);
      return updated;
    });
  }

  async linkReplacementTrees(deadTreeId, buildReplacementFn) {
    return this._enqueueWrite(async () => {
      const store = await this._readStore();
      const deadIndex = store.trees.findIndex((t) => t.treeId === deadTreeId);
      if (deadIndex === -1) return null;

      const deadTree = store.trees[deadIndex];
      const nextSeq = (store.meta.lastSequence || 0) + 1;
      const replacementId = `TP-${String(nextSeq).padStart(4, '0')}`;

      const replacementTree = buildReplacementFn(replacementId, deadTree);
      const updatedDeadTree = {
        ...deadTree,
        replacedByTreeId: replacementId,
        timeline: [
          ...deadTree.timeline,
          {
            updateId: `UPD-${deadTree.treeId}-${String(deadTree.timeline.length + 1).padStart(3, '0')}`,
            observationDate: replacementTree.plantationDate,
            reportedCondition: 'replacement_registered',
            notes: `Replacement tree ${replacementId} registered. Original record preserved.`,
            evidenceType: 'independently_verified',
            submittedBy: replacementTree.caretaker.name,
            submittedAt: new Date().toISOString()
          }
        ]
      };

      store.meta.lastSequence = nextSeq;
      store.trees[deadIndex] = updatedDeadTree;
      store.trees.push(replacementTree);

      await this._writeStore(store);
      return { originalTree: updatedDeadTree, replacementTree };
    });
  }
}

module.exports = new TreeRepository();