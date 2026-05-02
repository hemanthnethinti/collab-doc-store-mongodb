require('dotenv').config();
const express = require('express');
const { connectDatabase, getDatabase, closeDatabase } = require('./db.js');
const {
  generateSlug,
  transformAuthorSchema,
  calculateWordCount,
  generateContentDiff,
} = require('./utils.js');
const documentRoutes = require('./routes/document.routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// ============= POST /api/documents - Create a new document =============
app.post('/api/documents', async (req, res) => {
  try {
    const { title, content, tags = [], authorName, authorEmail } = req.body;
    
    // Validate required fields
    if (!title || !content || !authorName) {
      return res.status(400).json({
        error: 'Missing required fields: title, content, authorName',
      });
    }
    
    const db = getDatabase();
    const collection = db.collection('documents');
    
    const slug = generateSlug(title);
    const now = new Date();
    
    const document = {
      slug,
      title,
      content,
      version: 1,
      tags: Array.isArray(tags) ? tags : [],
      metadata: {
        author: {
          id: `user-${Date.now()}`,
          name: authorName,
          email: authorEmail || null,
        },
        createdAt: now,
        updatedAt: now,
        wordCount: calculateWordCount(content),
      },
      revision_history: [],
    };
    
    const result = await collection.insertOne(document);
    
    res.status(201).json({
      _id: result.insertedId,
      ...document,
    });
  } catch (err) {
    console.error('Error creating document:', err);
    
    // Handle duplicate slug error
    if (err.code === 11000) {
      return res.status(409).json({
        error: 'A document with this slug already exists',
      });
    }
    
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============= GET /api/documents/:slug - Retrieve a single document =============
app.get('/api/documents/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    
    const db = getDatabase();
    const collection = db.collection('documents');
    
    const document = await collection.findOne({ slug });
    
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    // Apply lazy migration: transform old author schema to new
    const transformedDocument = transformAuthorSchema(document);
    
    res.json(transformedDocument);
  } catch (err) {
    console.error('Error retrieving document:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Move OCC update into service/controller/route
app.use('/api', documentRoutes);

// ============= DELETE /api/documents/:slug - Delete a document =============
app.delete('/api/documents/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    
    const db = getDatabase();
    const collection = db.collection('documents');
    
    const result = await collection.deleteOne({ slug });
    
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    res.status(204).send();
  } catch (err) {
    console.error('Error deleting document:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============= GET /api/search - Full-text search with tag filtering =============
app.get('/api/search', async (req, res) => {
  try {
    const { q, tags } = req.query;
    
    if (!q) {
      return res.status(400).json({ error: 'Search query parameter "q" is required' });
    }
    
    const db = getDatabase();
    const collection = db.collection('documents');
    
    // Build query: text search + optional tag filtering
    const query = {
      $text: { $search: q },
    };
    
    // If tags filter is provided, add it to the query
    if (tags) {
      const tagArray = tags.split(',').map(t => t.trim());
      query.tags = { $all: tagArray };
    }
    
    // Find documents with text search, get score, sort by relevance
    const results = await collection
      .find(query, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } })
      .toArray();
    
    // Transform old schema if present
    const transformed = results.map(doc => transformAuthorSchema(doc));
    
    res.json(transformed);
  } catch (err) {
    console.error('Error searching documents:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============= GET /api/analytics/most-edited - Top 10 most edited documents =============
app.get('/api/analytics/most-edited', async (req, res) => {
  try {
    const db = getDatabase();
    const collection = db.collection('documents');
    
    const results = await collection
      .aggregate([
        {
          $project: {
            _id: 1,
            slug: 1,
            title: 1,
            editCount: { $size: '$revision_history' },
          },
        },
        {
          $sort: { editCount: -1 },
        },
        {
          $limit: 10,
        },
      ])
      .toArray();
    
    res.json(results);
  } catch (err) {
    console.error('Error calculating most-edited:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============= GET /api/analytics/tag-cooccurrence - Tag pair frequency =============
app.get('/api/analytics/tag-cooccurrence', async (req, res) => {
  try {
    const db = getDatabase();
    const collection = db.collection('documents');
    
    const results = await collection
      .aggregate([
        // Unwind tags to get individual documents per tag
        {
          $unwind: '$tags',
        },
        // Group by document to get all tags together
        {
          $group: {
            _id: '$_id',
            tags: { $push: '$tags' },
          },
        },
        // Unwind again to create tag combinations
        {
          $unwind: '$tags',
        },
        // Create the second tag for pairing
        {
          $unwind: '$tags',
        },
        // Group to find pairs and count them
        {
          $group: {
            _id: {
              tag1: { $min: '$tags' },
              tag2: { $max: '$tags' },
            },
            count: { $sum: 1 },
          },
        },
        // Filter out self-pairs
        {
          $match: {
            '_id.tag1': { $ne: { $literal: null } },
            '_id.tag2': { $ne: { $literal: null } },
          },
        },
        // Sort by count descending
        {
          $sort: { count: -1 },
        },
        // Project to desired output format
        {
          $project: {
            _id: 0,
            tags: ['$_id.tag1', '$_id.tag2'],
            count: 1,
          },
        },
      ])
      .toArray();
    
    res.json(results);
  } catch (err) {
    console.error('Error calculating tag cooccurrence:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============= Error handling =============
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ============= Start server =============
async function startServer() {
  try {
    // Connect to database
    await connectDatabase();
    
    // Run seeding if enabled
    if (process.env.SEEDING_ENABLED === 'true') {
      const db = getDatabase();
      const count = await db.collection('documents').countDocuments();
      
      if (count === 0) {
        console.log('Database is empty. Seeding...');
        // Import and run seeding without exiting
        const { seedDatabase } = require('../scripts/seed.js');
        await seedDatabase(false);
      } else {
        console.log(`Database already has ${count} documents.`);
      }
    }
    
    // Start Express server
    app.listen(PORT, () => {
      console.log(`✓ API Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down gracefully...');
  await closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\nTermination signal received...');
  await closeDatabase();
  process.exit(0);
});

startServer();
