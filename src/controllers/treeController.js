const treeService = require('../services/treeService');

exports.getDashboard = async (req, res) => {
  try {
    if (typeof treeService.getDashboardSummary === 'function') {
      const summary = await treeService.getDashboardSummary();
      const trees =
        typeof treeService.listTrees === 'function' ? await treeService.listTrees() : [];
      return res.json({ ...summary, trees });
    }
    if (typeof treeService.getDashboard === 'function') {
      return res.json(await treeService.getDashboard());
    }
    const trees = await treeService.listTrees();
    return res.json({ kpis: { totalTrees: trees.length }, trees });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load dashboard' });
  }
};

exports.getTrees = async (req, res) => {
  try {
    const trees = await treeService.listTrees(req.query || {});
    return res.json({ trees });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch trees' });
  }
};

exports.createTree = async (req, res) => {
  try {
    const body = req.body || {};
    const payload = {
      ...body,
      organisation:
        body.organisation ||
        body.organisationName ||
        body.organizationName ||
        body.orgName ||
        body.organization ||
        '',
      location: body.location || body.locationText || '',
      plantationDate: body.plantationDate || body.plantedDate || '',
      initialCondition:
        body.initialCondition || body.condition || body.status || 'alive'
    };

    const created = await treeService.registerTree(payload);
    if (created && created.error) {
      return res.status(400).json({ error: created.error });
    }
    return res.status(201).json({ tree: created });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to register tree' });
  }
};

exports.getTreeById = async (req, res) => {
  try {
    const tree = await treeService.getTreeById(req.params.treeId);
    if (!tree) {
      return res.status(404).json({ error: `Tree ${req.params.treeId} not found` });
    }
    return res.json({ tree });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch tree' });
  }
};

exports.getTreeTimeline = async (req, res) => {
  try {
    const result = await treeService.getTreeTimeline(req.params.treeId);
    if (!result) {
      return res.status(404).json({ error: `Tree ${req.params.treeId} not found` });
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load timeline' });
  }
};

exports.addTreeUpdate = async (req, res) => {
  try {
    const result = await treeService.addTreeUpdate(req.params.treeId, req.body || {});
    if (result && result.error) {
      return res.status(result.error.status || 400).json({ error: result.error.message });
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update tree' });
  }
};

exports.createReplacementTree = async (req, res) => {
  try {
    const result = await treeService.registerReplacementTree(
      req.params.treeId,
      req.body || {}
    );
    if (result && result.error) {
      return res.status(result.error.status || 400).json({ error: result.error.message });
    }
    return res.status(201).json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create replacement tree' });
  }
};