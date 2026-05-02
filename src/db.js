const { MongoClient } = require('mongodb');

let client = null;
let db = null;

async function connectDatabase() {
  if (client) {
    return db;
  }

  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017';
  const databaseName = process.env.DATABASE_NAME || 'collab_wiki';

  try {
    client = new MongoClient(mongoUri);
    await client.connect();
    console.log('Connected to MongoDB');
    
    db = client.db(databaseName);
    
    // Initialize indexes
    await initializeIndexes();
    
    return db;
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err);
    throw err;
  }
}

function getClient() {
  if (!client) throw new Error('Database client not connected. Call connectDatabase first.');
  return client;
}

async function initializeIndexes() {
  const collection = db.collection('documents');
  
  // Unique index on slug
  await collection.createIndex({ slug: 1 }, { unique: true });
  console.log('Created unique index on slug');
  
  // Text index on title and content
  await collection.createIndex({ title: 'text', content: 'text' });
  console.log('Created text index on title and content');
}

function getDatabase() {
  if (!db) {
    throw new Error('Database not connected. Call connectDatabase first.');
  }
  return db;
}

async function closeDatabase() {
  if (client) {
    await client.close();
    console.log('Disconnected from MongoDB');
    client = null;
    db = null;
  }
}

module.exports = {
  connectDatabase,
  getDatabase,
  closeDatabase,
  getClient,
};
