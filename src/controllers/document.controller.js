const documentService = require('../services/document.service.js');

async function updateDocumentController(req, res) {
  try {
    const { slug } = req.params;
    const updatedDoc = await documentService.updateDocument(slug, req.body);

    if (!updatedDoc) {
      const latest = await documentService.getLatestDocument(slug);

      return res.status(409).json({
        message: 'Version conflict',
        latest,
      });
    }

    return res.status(200).json(updatedDoc);
  } catch (err) {
    console.error('Error in updateDocumentController:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  updateDocumentController,
};
