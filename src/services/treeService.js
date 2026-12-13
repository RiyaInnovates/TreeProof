const treeRepository = require('../repositories/treeRepository');

const VALID_EVIDENCE = ['self_reported', 'independently_verified'];
const ACTIVE_STATUSES = ['awaiting_verification', 'reported_alive', 'needs_attention'];

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function diffDays(earlierIso, laterIso) {
  const start = new Date(`${earlierIso}T00:00:00Z`).getTime();
  const end = new Date(`${laterIso}T00:00:00Z`).getTime();
  return Math.max(0, Math.floor((end - start) / (1000 * 60 * 60 * 24)));
}

function addDaysIso(isoDate, days) {
  const base = new Date(`${isoDate}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function enrichTree(tree, options = { publicOnly: false }) {
  const today = getTodayIsoDate();
  const canBeOverdue =
    ACTIVE_STATUSES.includes(tree.status) && Boolean(tree.nextVerificationDate);
  const isOverdue = canBeOverdue && today > tree.nextVerificationDate;
  const daysOverdue = isOverdue ? diffDays(tree.nextVerificationDate, today) : 0;

  const isReplacement = Boolean(tree.replacesTreeId);

  const sanitizedCaretaker = options.publicOnly
    ? { name: tree.caretaker.name }
    : { name: tree.caretaker.name, contact: tree.caretaker.contact };

  return {
    ...tree,
    caretaker: sanitizedCaretaker,
    isOverdue,
    daysOverdue,
    isReplacement
  };
}

function mapConditionToStatus(condition) {
  const normalized = String(condition || '').trim().toLowerCase();
  switch (normalized) {
    case 'alive':
    case 'reported_alive':
      return 'reported_alive';
    case 'dead':
    case 'reported_dead':
      return 'reported_dead';
    case 'needs_attention':
    case 'needs attention':
      return 'needs_attention';
    default:
      return 'awaiting_verification';
  }
}

class TreeService {
  async listTrees(filters = {}, options = { publicOnly: false }) {
    const rawTrees = await treeRepository.findAll();
    let list = rawTrees.map((t) => enrichTree(t, options));

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (t) =>
          t.treeId.toLowerCase().includes(q) ||
          t.species.toLowerCase().includes(q) ||
          t.location.toLowerCase().includes(q) ||
          t.organisation.toLowerCase().includes(q) ||
          t.caretaker.name.toLowerCase().includes(q)
      );
    }

    if (filters.status && filters.status !== 'all') {
      list = list.filter((t) => t.status === filters.status);
    }

    if (filters.organisation && filters.organisation !== 'all') {
      list = list.filter(
        (t) => t.organisation.toLowerCase() === filters.organisation.trim().toLowerCase()
      );
    }

    if (filters.overdue === 'true' || filters.overdue === true) {
      list = list.filter((t) => t.isOverdue);
    }

    return list;
  }

  async getTreeById(treeId, options = { publicOnly: false }) {
    const tree = await treeRepository.findById(treeId);
    if (!tree) return null;
    return enrichTree(tree, options);
  }

  async getTreeTimeline(treeId) {
    const tree = await treeRepository.findById(treeId);
    if (!tree) return null;
    return {
      treeId: tree.treeId,
      status: tree.status,
      timeline: [...tree.timeline].sort((a, b) =>
        a.observationDate.localeCompare(b.observationDate)
      )
    };
  }

  async registerTree(payload) {
    const evidenceType = VALID_EVIDENCE.includes(payload.evidenceType)
      ? payload.evidenceType
      : 'self_reported';

    const rawCond = String(
      payload.initialCondition || payload.condition || payload.status || 'alive'
    )
      .trim()
      .toLowerCase();

    const initialCondition =
      rawCond === 'alive' || rawCond === 'reported_alive'
        ? 'alive'
        : rawCond === 'needs_attention' || rawCond === 'needs attention'
        ? 'needs_attention'
        : rawCond === 'dead' || rawCond === 'reported_dead'
        ? 'dead'
        : 'awaiting_verification';

    const initialStatus = mapConditionToStatus(initialCondition);

    const nextVerificationDate =
      payload.nextVerificationDate || addDaysIso(payload.plantationDate, 60);

    const created = await treeRepository.createTreeWithSequence((treeId) => ({
      treeId,
      species: payload.species.trim(),
      plantationDate: payload.plantationDate,
      location: payload.location.trim(),
      coordinates: payload.coordinates || null,
      caretaker: {
        name: payload.caretakerName.trim(),
        contact: (payload.caretakerContact || '').trim()
      },
      organisation: payload.organisation.trim(),
      status: initialStatus,
      nextVerificationDate,
      replacesTreeId: null,
      replacedByTreeId: null,
      createdAt: new Date().toISOString(),
      timeline: [
        {
          updateId: `UPD-${treeId}-001`,
          observationDate: payload.plantationDate,
          reportedCondition: initialCondition,
          notes: (payload.notes || 'Initial tree registration logged.').trim(),
          evidenceType,
          submittedBy: payload.caretakerName.trim(),
          submittedAt: new Date().toISOString()
        }
      ]
    }));

    return enrichTree(created);
  }

  async addTreeUpdate(treeId, payload) {
    const existing = await treeRepository.findById(treeId);
    if (!existing) {
      return { error: { status: 404, message: `Tree ${treeId} not found.` } };
    }

    if (existing.status === 'reported_dead') {
      return {
        error: {
          status: 409,
          message: `Tree ${treeId} is permanently recorded as dead. Register a replacement tree instead of altering its history.`
        }
      };
    }

    const evidenceType = VALID_EVIDENCE.includes(payload.evidenceType)
      ? payload.evidenceType
      : 'self_reported';

    const nextStatus = mapConditionToStatus(payload.reportedCondition);
    const nextVerificationDate =
      payload.reportedCondition === 'dead'
        ? null
        : payload.nextVerificationDate || addDaysIso(payload.observationDate, 60);

    const updated = await treeRepository.updateTreeById(treeId, (current) => {
      const nextNum = current.timeline.length + 1;
      const entry = {
        updateId: `UPD-${current.treeId}-${String(nextNum).padStart(3, '0')}`,
        observationDate: payload.observationDate,
        reportedCondition: payload.reportedCondition,
        notes: (payload.notes || '').trim(),
        evidenceType,
        submittedBy: (payload.submittedBy || current.caretaker.name).trim(),
        submittedAt: new Date().toISOString()
      };

      return {
        ...current,
        status: nextStatus,
        nextVerificationDate,
        timeline: [...current.timeline, entry]
      };
    });

    return { tree: enrichTree(updated) };
  }

  async registerReplacementTree(deadTreeId, payload) {
    const original = await treeRepository.findById(deadTreeId);
    if (!original) {
      return { error: { status: 404, message: `Original tree ${deadTreeId} not found.` } };
    }

    if (original.status !== 'reported_dead') {
      return {
        error: {
          status: 409,
          message: `Replacement trees can only be linked to a tree marked as dead (${deadTreeId} is currently ${original.status}).`
        }
      };
    }

    if (original.replacedByTreeId) {
      return {
        error: {
          status: 409,
          message: `Tree ${deadTreeId} already has replacement ${original.replacedByTreeId}.`
        }
      };
    }

    const evidenceType = VALID_EVIDENCE.includes(payload.evidenceType)
      ? payload.evidenceType
      : 'self_reported';

    const result = await treeRepository.linkReplacementTrees(
      deadTreeId,
      (replacementId, deadTree) => {
        const species = (payload.species || deadTree.species).trim();
        const location = (payload.location || deadTree.location).trim();
        const organisation = (payload.organisation || deadTree.organisation).trim();
        const caretakerName = (payload.caretakerName || deadTree.caretaker.name).trim();
        const caretakerContact = (
          payload.caretakerContact ||
          deadTree.caretaker.contact ||
          ''
        ).trim();

        return {
          treeId: replacementId,
          species,
          plantationDate: payload.plantationDate,
          location,
          coordinates: payload.coordinates || deadTree.coordinates || null,
          caretaker: { name: caretakerName, contact: caretakerContact },
          organisation,
          status: 'reported_alive',
          nextVerificationDate:
            payload.nextVerificationDate || addDaysIso(payload.plantationDate, 60),
          replacesTreeId: deadTree.treeId,
          replacedByTreeId: null,
          createdAt: new Date().toISOString(),
          timeline: [
            {
              updateId: `UPD-${replacementId}-001`,
              observationDate: payload.plantationDate,
              reportedCondition: 'alive',
              notes: (
                payload.notes ||
                `Registered as replacement for dead tree ${deadTree.treeId}.`
              ).trim(),
              evidenceType,
              submittedBy: caretakerName,
              submittedAt: new Date().toISOString()
            }
          ]
        };
      }
    );

    return {
      originalTree: enrichTree(result.originalTree),
      replacementTree: enrichTree(result.replacementTree)
    };
  }

  async getDashboardSummary() {
    const trees = (await treeRepository.findAll()).map((t) => enrichTree(t));

    const totalTrees = trees.length;
    const aliveCount = trees.filter(
      (t) => t.status === 'reported_alive' || t.status === 'awaiting_verification'
    ).length;
    const deadCount = trees.filter((t) => t.status === 'reported_dead').length;
    const awaitingCount = 0;
    const needsAttentionCount = trees.filter((t) => t.status === 'needs_attention').length;
    const overdueCount = trees.filter((t) => t.isOverdue).length;
    const replacementCount = trees.filter((t) => t.isReplacement).length;

    const evaluatedCount = aliveCount + deadCount;
    const survivalRate =
      evaluatedCount > 0 ? Number(((aliveCount / evaluatedCount) * 100).toFixed(1)) : 0;

    const orgMap = new Map();
    for (const tree of trees) {
      const key = tree.organisation;
      if (!orgMap.has(key)) {
        orgMap.set(key, {
          organisation: key,
          total: 0,
          alive: 0,
          dead: 0,
          overdue: 0,
          replacements: 0
        });
      }
      const row = orgMap.get(key);
      row.total += 1;
      if (tree.status === 'reported_alive' || tree.status === 'awaiting_verification') {
        row.alive += 1;
      }
      if (tree.status === 'reported_dead') row.dead += 1;
      if (tree.isOverdue) row.overdue += 1;
      if (tree.isReplacement) row.replacements += 1;
    }

    const recentActivity = [];
    for (const tree of trees) {
      for (const item of tree.timeline) {
        recentActivity.push({
          treeId: tree.treeId,
          species: tree.species,
          organisation: tree.organisation,
          updateId: item.updateId,
          observationDate: item.observationDate,
          reportedCondition: item.reportedCondition,
          evidenceType: item.evidenceType,
          notes: item.notes,
          submittedAt: item.submittedAt
        });
      }
    }

    recentActivity.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

    return {
      kpis: {
        totalTrees,
        aliveCount,
        deadCount,
        awaitingCount,
        needsAttentionCount,
        overdueCount,
        replacementCount,
        survivalRate
      },
      organisations: Array.from(orgMap.values()),
      recentActivity: recentActivity.slice(0, 10)
    };
  }
}

module.exports = new TreeService();