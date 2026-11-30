const router = require('express').Router();
const multer = require('multer');

const c = require('./profile.controller');
const { authRequired } = require('../../middleware/auth');
const env = require('../../config/env');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.avatarMaxSizeMb * 1024 * 1024,
    files: 1,
  },
});

/** Translate multer's internal errors into clean 400 responses. */
function photoUpload(req, res, next) {
  upload.single('photo')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? `Profile photo must be ${env.avatarMaxSizeMb} MB or smaller`
        : error.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Upload a single image in the "photo" field'
          : 'Invalid photo upload';
      const clientError = new Error(message);
      clientError.status = 400;
      return next(clientError);
    }
    return next(error);
  });
}

// Every route is self-scoped: the user id comes only from the JWT, never from
// a request parameter or body, so one account cannot edit another's settings.
router.use(authRequired);

router.get('/', c.get);
router.patch('/', c.update);

router.patch('/preferences', c.updatePreferences);
router.patch('/password', c.changePassword);

router.get('/photo', c.getPhoto);
router.put('/photo', photoUpload, c.uploadPhoto);
router.delete('/photo', c.removePhoto);

router.post('/sessions/revoke-others', c.revokeOtherSessions);

module.exports = router;
