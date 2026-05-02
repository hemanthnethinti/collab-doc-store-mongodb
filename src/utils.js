// Generate URL-friendly slug from title
function generateSlug(title) {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Transform old author schema (string) to new schema (object)
function transformAuthorSchema(document) {
  if (!document) return document;
  
  const doc = { ...document };
  
  if (doc.metadata && doc.metadata.author) {
    if (typeof doc.metadata.author === 'string') {
      // Old schema: transform to new object format
      doc.metadata.author = {
        id: null,
        name: doc.metadata.author,
        email: null,
      };
    }
  }
  
  return doc;
}

// Calculate word count
function calculateWordCount(content) {
  if (!content) return 0;
  return content.trim().split(/\s+/).length;
}

// Generate content diff summary (simple implementation)
function generateContentDiff(oldContent, newContent) {
  if (!oldContent && newContent) return 'Initial content';
  if (oldContent === newContent) return 'No changes';
  
  // Simple approach: return a summary
  const oldLength = (oldContent || '').length;
  const newLength = newContent.length;
  const diff = newLength - oldLength;
  
  if (diff > 0) {
    return `Added ${diff} characters`;
  } else if (diff < 0) {
    return `Removed ${Math.abs(diff)} characters`;
  }
  return 'Updated content';
}

module.exports = {
  generateSlug,
  transformAuthorSchema,
  calculateWordCount,
  generateContentDiff,
};
