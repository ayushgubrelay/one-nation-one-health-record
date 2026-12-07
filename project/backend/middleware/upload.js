const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.txt',
  '.csv',
  '.json',
  '.xml',
  '.doc',
  '.docx',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/json',
  'application/xml',
  'text/xml',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}-${safeBase}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error(`Unsupported file extension: ${ext}`);
    err.statusCode = 400;
    return cb(err, false);
  }
  const mime = String(file.mimetype || '').toLowerCase().split(';')[0].trim();
  if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
    const err = new Error(`Unsupported MIME type: ${mime}`);
    err.statusCode = 400;
    return cb(err, false);
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 },
});

/**
 * Handles multipart/form-data with flexible field names while passing through application/json requests.
 */
const optionalMultipartUpload = (fieldNames = ['document', 'report', 'file']) => {
  const fieldsConfig = fieldNames.map((name) => ({ name, maxCount: 5 }));
  const middleware = upload.fields(fieldsConfig);

  return (req, res, next) => {
    if (req.is('multipart/form-data')) {
      return middleware(req, res, (err) => {
        if (err) return next(err);
        if (req.files && !req.file) {
          for (const field of fieldNames) {
            if (req.files[field] && req.files[field].length > 0) {
              req.file = req.files[field][0];
              break;
            }
          }
        }
        next();
      });
    }
    return next();
  };
};

module.exports = {
  upload,
  optionalMultipartUpload,
  uploadDir,
};
