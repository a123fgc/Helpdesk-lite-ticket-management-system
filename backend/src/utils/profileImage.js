const path = require('path');
const env = require('../config/env');

/**
 * Profile-photo validation. Both the declared MIME type/extension AND the
 * file's magic bytes are checked, so renaming an executable to .png cannot
 * smuggle a non-image onto the server.
 *
 * Uses multer's memory storage: the buffer is validated before anything is
 * written to disk, so rejected uploads leave no files behind.
 */
const ALLOWED_IMAGE_TYPES = {
  '.jpg': {
    mimeType: 'image/jpeg',
    matches: (h) => h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff,
  },
  '.jpeg': {
    mimeType: 'image/jpeg',
    matches: (h) => h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff,
  },
  '.png': {
    mimeType: 'image/png',
    matches: (h) => h.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  '.gif': {
    mimeType: 'image/gif',
    matches: (h) => ['GIF87a', 'GIF89a'].includes(h.subarray(0, 6).toString()),
  },
  '.webp': {
    mimeType: 'image/webp',
    matches: (h) => h.subarray(0, 4).toString() === 'RIFF' && h.subarray(8, 12).toString() === 'WEBP',
  },
};

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function maxAvatarBytes() {
  return env.avatarMaxSizeMb * 1024 * 1024;
}

function assertProfileImage(file, maxBytes = maxAvatarBytes()) {
  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) {
    throw badRequest('Choose an image to upload');
  }
  if (file.buffer.length > maxBytes) {
    throw badRequest(`Profile photo must be ${env.avatarMaxSizeMb} MB or smaller`);
  }

  const extension = path.extname(file.originalname || '').toLowerCase();
  const type = ALLOWED_IMAGE_TYPES[extension];
  if (!type || file.mimetype !== type.mimeType) {
    throw badRequest('Only JPEG, PNG, GIF and WebP images are allowed');
  }
  if (!type.matches(file.buffer.subarray(0, 12))) {
    throw badRequest('Image content does not match its file type');
  }
  return { extension, mimeType: type.mimeType };
}

module.exports = { ALLOWED_IMAGE_TYPES, assertProfileImage, maxAvatarBytes };
