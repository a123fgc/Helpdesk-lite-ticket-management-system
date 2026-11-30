const router = require('express').Router();
const c = require('./surveys.controller');
const { surveyReadLimiter, surveySubmitLimiter } = require('../../middleware/rateLimits');

// Unauthenticated by design: the 64-hex token is the credential. Both routes
// are IP-rate-limited so a stolen link cannot be brute-forced or flooded.
router.get('/:token', surveyReadLimiter, c.get);
router.post('/:token/submit', surveySubmitLimiter, c.submit);
// Convenience variant used by simple form hosts that POST the whole payload.
router.post('/submit', surveySubmitLimiter, c.submitLegacy);

module.exports = router;
