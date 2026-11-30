const svc = require('./surveys.service');

/** Public: token in the URL path. No customer login required. */
exports.get = async (req, res, next) => {
  try { res.json(await svc.getByToken(req.params.token)); } catch (e) { next(e); }
};

exports.submit = async (req, res, next) => {
  try {
    const out = await svc.submitSurvey({
      ...req.body,
      token: req.params.token,
    });
    res.json(out);
  } catch (e) { next(e); }
};

/** Legacy Make.com integration (X-API-Key + Idempotency-Key), token in body. */
exports.submitLegacy = async (req, res, next) => {
  try { res.json(await svc.submitSurvey(req.body)); } catch (e) { next(e); }
};

/** Admin staff endpoints (mounted behind auth + admin role). */
exports.list = async (req, res, next) => {
  try { res.json(await svc.listAdminSurveys({ filters: req.query })); } catch (e) { next(e); }
};

exports.analytics = async (_req, res, next) => {
  try { res.json(await svc.analytics()); } catch (e) { next(e); }
};

exports.getById = async (req, res, next) => {
  try { res.json(await svc.getAdminSurvey(req.params.id)); } catch (e) { next(e); }
};
