const router = require('express').Router();
const c = require('./surveys.controller');
const { authRequired } = require('../../middleware/auth');
const { requireRole } = require('../../middleware/role');

// Defense in depth: these endpoints stay protected even if the router is
// mounted somewhere other than /api/admin.
router.use(authRequired, requireRole('admin'));

router.get('/analytics', c.analytics);
router.get('/', c.list);
router.get('/:id', c.getById);

module.exports = router;
