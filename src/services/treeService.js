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
  const safeDate = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(String(isoDate).trim())
    ? String(isoDate).trim()
    : getTodayIsoDate();
  const base = new Date(`${safeDate}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function enrichTree(tree, options = { publicOnly: false }) {
  const safeTree = tree && typeof tree === 'object' ? tree : {};
  const today = getTodayIsoDate();
  const canBeOverdue =
    ACTIVE_STATUSES.includes(safeTree.status) &&
    Boolean(safeTree.nextVerificationDate);
  const isOverdue = canBeOverdue && today > safeTree.nextVerificationDate;
  const daysOverdue = isOverdue ? diffDays(safeTree.nextVerificationDate, today) : 0;

  const isReplacement = Boolean(safeTree.replacesTreeId);
  const caretaker =
    safeTree.caretaker && typeof safeTree.caretaker === 'object'
      ? safeTree.caretaker
      : {};

  const sanitizedCaretaker = options.publicOnly
    ? { name: caretaker.name || '' }
    : { name: caretaker.name || '', contact: caretaker.contact || '' };

  return {
    ...safeTree,
    id: safeTree.treeId || safeTree.id || '',
    treeId: safeTree.treeId || safeTree.id || '',
    species: safeTree.species || '',
    location: safeTree.location || '',
    organisation: safeTree.organisation || '',
    status: safeTree.status || 'reported_alive',
    timeline: Array.isArray(safeTree.timeline) ? safeTree.timeline : [],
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
      return 'reported_alive';
  }
}

class TreeService {
  async listTrees(filters = {}, options = { publicOnly: false }) {
    const rawTrees = await treeRepository.findAll();
    let list = (Array.isArray(rawTrees) ? rawTrees : []).map((t) =>
      enrichTree(t, options)
    );

    if (filters && filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim().toLowerCase();
      list = list.filter(
        (t) =>
          String(t.treeId || '').toLowerCase().includes(q) ||
          String(t.species || '').toLowerCase().includes(q) ||
          String(t.location || '').toLowerCase().includes(q) ||
          String(t.organisation || '').toLowerCase().includes(q) ||
          String((t.caretaker && t.caretaker.name) || '').toLowerCase().includes(q)
      );
    }

    if (filters && filters.status && filters.status !== 'all') {
      list = list.filter((t) => t.status === filters.status);
    }

    if (filters && filters.organisation && filters.organisation !== 'all') {
      const targetOrg = String(filters.organisation).trim().toLowerCase();
      list = list.filter(
        (t) => String(t.organisation || '').toLowerCase() === targetOrg
      );
    }

    if (filters && (filters.overdue === 'true' || filters.overdue === true)) {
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
    const timeline = Array.isArray(tree.timeline) ? tree.timeline : [];
    return {
      treeId: tree.treeId,
      status: tree.status,
      timeline: [...timeline].sort((a, b) =>
        String(a.observationDate || '').localeCompare(String(b.observationDate || ''))
      )
    };
  }

  async registerTree(payload = {}) {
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
        : 'alive';

    const initialStatus = mapConditionToStatus(initialCondition);
    const plantationDate = payload.plantationDate || getTodayIsoDate();
    const nextVerificationDate =
      payload.nextVerificationDate || addDaysIso(plantationDate, 60);

    const species = String(payload.species || '').trim();
    const location = String(payload.location || '').trim();
    const caretakerName = String(payload.caretakerName || '').trim();
    const caretakerContact = String(payload.caretakerContact || '').trim();
    const organisation = String(payload.organisation || '').trim();
    const notes = String(
      payload.notes || 'Initial tree registration logged.'
    ).trim();

    const created = await treeRepository.createTreeWithSequence((treeId) => ({
      treeId,
      species,
      plantationDate,
      location,
      coordinates: payload.coordinates || null,
      caretaker: {
        name: caretakerName,
        contact: caretakerContact
      },
      organisation,
      status: initialStatus,
      nextVerificationDate,
      replacesTreeId: null,
      replacedByTreeId: null,
      createdAt: new Date().toISOString(),
      timeline: [
        {
          updateId: `UPD-${treeId}-001`,
          observationDate: plantationDate,
          reportedCondition: initialCondition,
          notes,
          evidenceType,
          submittedBy: caretakerName,
          submittedAt: new Date().toISOString()
        }
      ]
    }));

    return enrichTree(created);
  }

  async addTreeUpdate(treeId, payload = {}) {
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

    const reportedCondition = String(payload.reportedCondition || 'alive')
      .trim()
      .toLowerCase();
    const observationDate = payload.observationDate || getTodayIsoDate();
    const nextStatus = mapConditionToStatus(reportedCondition);
    const nextVerificationDate =
      reportedCondition === 'dead'
        ? null
        : payload.nextVerificationDate || addDaysIso(observationDate, 60);

    const updated = await treeRepository.updateTreeById(treeId, (current) => {
      const currentTimeline = Array.isArray(current.timeline) ? current.timeline : [];
      const nextNum = currentTimeline.length + 1;
      const defaultSubmitter =
        (current.caretaker && current.caretaker.name) || 'Caretaker';

      const entry = {
        updateId: `UPD-${current.treeId}-${String(nextNum).padStart(3, '0')}`,
        observationDate,
        reportedCondition,
        notes: String(payload.notes || '').trim(),
        evidenceType,
        submittedBy: String(payload.submittedBy || defaultSubmitter).trim(),
        submittedAt: new Date().toISOString()
      };

      return {
        ...current,
        status: nextStatus,
        nextVerificationDate,
        timeline: [...currentTimeline, entry]
      };
    });

    return { tree: enrichTree(updated) };
  }

  async registerReplacementTree(deadTreeId, payload = {}) {
    const original = await treeRepository.findById(deadTreeId);
    if (!original) {
      return {
        error: { status: 404, message: `Original tree ${deadTreeId} not found.` }
      };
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
        const origCaretaker =
          deadTree.caretaker && typeof deadTree.caretaker === 'object'
            ? deadTree.caretaker
            : {};
        const species = String(payload.species || deadTree.species || '').trim();
        const location = String(payload.location || deadTree.location || '').trim();
        const organisation = String(
          payload.organisation || deadTree.organisation || ''
        ).trim();
        const caretakerName = String(
          payload.caretakerName || origCaretaker.name || ''
        ).trim();
        const caretakerContact = String(
          payload.caretakerContact || origCaretaker.contact || ''
        ).trim();
        const plantationDate = payload.plantationDate || getTodayIsoDate();

        return {
          treeId: replacementId,
          species,
          plantationDate,
          location,
          coordinates: payload.coordinates || deadTree.coordinates || null,
          caretaker: { name: caretakerName, contact: caretakerContact },
          organisation,
          status: 'reported_alive',
          nextVerificationDate:
            payload.nextVerificationDate || addDaysIso(plantationDate, 60),
          replacesTreeId: deadTree.treeId,
          replacedByTreeId: null,
          createdAt: new Date().toISOString(),
          timeline: [
            {
              updateId: `UPD-${replacementId}-001`,
              observationDate: plantationDate,
              reportedCondition: 'alive',
              notes: String(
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

    if (!result) {
      return {
        error: { status: 404, message: `Original tree ${deadTreeId} not found.` }
      };
    }

    return {
      originalTree: enrichTree(result.originalTree),
      replacementTree: enrichTree(result.replacementTree)
    };
  }

  async getDashboardSummary() {
    const rawTrees = await treeRepository.findAll();
    const trees = (Array.isArray(rawTrees) ? rawTrees : []).map((t) =>
      enrichTree(t)
    );

    const totalTrees = trees.length;
    const aliveCount = trees.filter(
      (t) => t.status === 'reported_alive' || t.status === 'awaiting_verification'
    ).length;
    const deadCount = trees.filter((t) => t.status === 'reported_dead').length;
    const awaitingCount = 0;
    const needsAttentionCount = trees.filter(
      (t) => t.status === 'needs_attention'
    ).length;
    const overdueCount = trees.filter((t) => t.isOverdue).length;
    const replacementCount = trees.filter((t) => t.isReplacement).length;

    const evaluatedCount = aliveCount + deadCount;
    const survivalRate =
      evaluatedCount > 0 ? Number(((aliveCount / evaluatedCount) * 100).toFixed(1)) : 0;

    const orgMap = new Map();
    for (const tree of trees) {
      const key = tree.organisation || 'Unassigned';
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
      const timeline = Array.isArray(tree.timeline) ? tree.timeline : [];
      for (const item of timeline) {
        recentActivity.push({
          treeId: tree.treeId,
          species: tree.species,
          organisation: tree.organisation,
          updateId: item.updateId,
          observationDate: item.observationDate,
          reportedCondition: item.reportedCondition,
          evidenceType: item.evidenceType,
          notes: item.notes,
          submittedAt: item.submittedAt || ''
        });
      }
    }

    recentActivity.sort((a, b) =>
      String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''))
    );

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
