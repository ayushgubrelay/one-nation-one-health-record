const express = require('express');
const { downloadDocumentByFilename } = require('../controllers/documentController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/:filename', downloadDocumentByFilename);

module.exports = router;
