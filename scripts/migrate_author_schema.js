require('dotenv').config();
const { connectDatabase, getDatabase, closeDatabase } = require('../src/db.js');

async function migrateAuthorSchema() {
  try {
    await connectDatabase();
    const db = getDatabase();
    const collection = db.collection('documents');
    
    console.log('Starting schema migration for author field...');
    
    // Find all documents with old author schema (string type)
    const oldSchemaCount = await collection.countDocuments({
      'metadata.author': { $type: 'string' },
    });
    
    if (oldSchemaCount === 0) {
      console.log('✓ No documents with old author schema found. Migration complete!');
      await closeDatabase();
      process.exit(0);
    }
    
    console.log(`Found ${oldSchemaCount} documents to migrate...`);
    
    const batchSize = 1000;
    let processed = 0;
    let migratedCount = 0;
    
    while (true) {
      // Fetch a batch of documents with old schema
      const batch = await collection
        .find({ 'metadata.author': { $type: 'string' } })
        .limit(batchSize)
        .toArray();
      
      if (batch.length === 0) {
        break;
      }
      
      // Prepare bulk write operations
      const operations = batch.map(doc => ({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              'metadata.author': {
                id: null,
                name: doc.metadata.author,
                email: null,
              },
            },
          },
        },
      }));
      
      // Execute bulk write
      const result = await collection.bulkWrite(operations);
      migratedCount += result.modifiedCount;
      processed += batch.length;
      
      console.log(`Migrated ${migratedCount}/${oldSchemaCount} documents...`);
      
      // If we got fewer documents than batch size, we've reached the end
      if (batch.length < batchSize) {
        break;
      }
    }
    
    console.log(`✓ Migration complete! Migrated ${migratedCount} documents.`);
    
    // Verify migration
    const remainingOldSchema = await collection.countDocuments({
      'metadata.author': { $type: 'string' },
    });
    
    if (remainingOldSchema === 0) {
      console.log('✓ Verification passed: All documents have been migrated.');
    } else {
      console.warn(`⚠ Warning: ${remainingOldSchema} documents still have old schema.`);
    }
    
    await closeDatabase();
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    await closeDatabase();
    process.exit(1);
  }
}

// Run migration
migrateAuthorSchema();
