const express = require('express');
const router = express.Router();
const treeController = require('../controllers/treeController');
const { validateTreeIdParam } = require('../middleware/security');

router.get('/dashboard', treeController.getDashboard);
router.get('/trees', treeController.getTrees);
router.post('/trees', treeController.createTree);

router.get('/trees/:treeId', validateTreeIdParam, treeController.getTreeById);
router.get('/trees/:treeId/timeline', validateTreeIdParam, treeController.getTreeTimeline);
router.post('/trees/:treeId/updates', validateTreeIdParam, treeController.addTreeUpdate);
router.post(
  '/trees/:treeId/replacements',
  validateTreeIdParam,
  treeController.createReplacementTree
);

module.exports = router;