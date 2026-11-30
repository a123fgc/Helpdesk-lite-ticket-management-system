const router = require('express').Router();
const c = require('./public.controller');
const { apiKeyRequired } = require('../../middleware/apiKey');
const { idempotency } = require('../../middleware/idempotency');

// Make.com calls these with X-API-Key + Idempotency-Key.
// Rate limiting is applied in app.js so it runs before API-key validation.
router.post('/survey', apiKeyRequired, idempotency, c.submitSurvey);

module.exports = router;
