const { getDatabase } = require('../db.js');

async function updateDocument(slug, data) {
  const db = getDatabase();
  const collection = db.collection('documents');

  const version = Number(data.version);
  const now = new Date();
  const result = await collection.findOneAndUpdate(
    { slug, version },
    {
      $set: {
        title: data.title,
        content: data.content,
        'metadata.updatedAt': now,
      },
      $inc: { version: 1 },
      $push: {
        revision_history: {
          $each: [
            {
              version: version + 1,
              updatedAt: now,
            },
          ],
          $slice: -20,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (result && result.value) {
    return result.value;
  }

  const latest = await collection.findOne({ slug });
  if (latest && latest.version === version + 1) {
    if (
      latest.metadata &&
      latest.metadata.updatedAt &&
      new Date(latest.metadata.updatedAt).getTime() === now.getTime()
    ) {
    return latest;
    }
  }

  return null;
}

async function getLatestDocument(slug) {
  const db = getDatabase();
  const collection = db.collection('documents');
  return collection.findOne({ slug });
}

module.exports = {
  updateDocument,
  getLatestDocument,
};
