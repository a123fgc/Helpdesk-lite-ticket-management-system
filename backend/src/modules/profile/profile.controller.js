const svc = require('./profile.service');
const validators = require('./profile.validation');

function context(req) {
  return { userId: req.user.sub, role: req.user.role, validators };
}

exports.get = async (req, res, next) => {
  try {
    res.json(await svc.getProfile(req.user.sub));
  } catch (e) { next(e); }
};

exports.update = async (req, res, next) => {
  try {
    res.json(await svc.updateProfile({ ...context(req), body: req.body }));
  } catch (e) { next(e); }
};

exports.updatePreferences = async (req, res, next) => {
  try {
    res.json(await svc.updatePreferences({ ...context(req), body: req.body }));
  } catch (e) { next(e); }
};

exports.changePassword = async (req, res, next) => {
  try {
    res.json(await svc.changePassword({ ...context(req), body: req.body }));
  } catch (e) { next(e); }
};

exports.uploadPhoto = async (req, res, next) => {
  try {
    res.json(await svc.uploadPhoto({ ...context(req), file: req.file }));
  } catch (e) { next(e); }
};

exports.removePhoto = async (req, res, next) => {
  try {
    res.json(await svc.removePhoto(context(req)));
  } catch (e) { next(e); }
};

exports.getPhoto = async (req, res, next) => {
  try {
    const { data, mimeType } = await svc.getPhoto(req.user.sub);
    res.set('Content-Type', mimeType);
    // Photos change from the settings page, so never let a browser/proxy
    // serve a stale copy. The endpoint is authenticated and self-scoped.
    res.set('Cache-Control', 'private, no-store, max-age=0');
    res.set('Content-Length', String(data.length));
    res.send(data);
  } catch (e) { next(e); }
};

exports.revokeOtherSessions = async (req, res, next) => {
  try {
    res.json(await svc.revokeOtherSessions(context(req)));
  } catch (e) { next(e); }
};
