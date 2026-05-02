const express = require('express');
const router = express.Router();
const { updateDocumentController } = require('../controllers/document.controller.js');

router.put('/documents/:slug', updateDocumentController);

module.exports = router;
