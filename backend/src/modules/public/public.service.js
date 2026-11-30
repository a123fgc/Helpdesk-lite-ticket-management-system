/**
 * Legacy Make.com callback. Kept as a thin adapter so the existing
 * X-API-Key + Idempotency-Key integration keeps working while all survey
 * validation/storage lives in one place (modules/surveys).
 */
const { submitSurvey } = require('../surveys/surveys.service');

module.exports = { submitSurvey };
