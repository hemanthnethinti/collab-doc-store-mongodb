# Collaborative Document Store - MongoDB Backend

A production-ready collaborative wiki backend built with Node.js and MongoDB, featuring advanced patterns like Optimistic Concurrency Control, schema evolution, and full-text search with analytics.

## Features

- **Optimistic Concurrency Control (OCC)**: Conflict-free collaborative editing without pessimistic locking
- **Lazy Schema Migration**: Seamless evolution from old to new author schema with on-read transformation
- **Background Migration**: Batch-based schema updates for millions of documents
- **Full-Text Search**: Fast, relevance-scored search with tag filtering
- **Analytics Pipelines**: Complex aggregations for insights (most-edited, tag co-occurrence)
- **Revision History**: Embedded document history tracking (last 20 revisions)
- **Containerized**: Complete Docker and Docker Compose setup for easy deployment

## Quick Start

### Prerequisites

- Docker and Docker Compose (or Node.js 18+ and MongoDB 7+)

### With Docker Compose

```bash
# Start all services
docker-compose up

# First run will automatically seed the database with 10,000 documents
# API will be available at http://localhost:3000
```

### Without Docker (Local Development)

```bash
# Install dependencies
npm install

# Set up environment
cp .env.example .env

# Connect to MongoDB and start server
npm start

# In another terminal, seed the database
npm run seed
```

## Environment Variables

See `.env.example`:

- `MONGO_URI`: MongoDB connection string
- `DATABASE_NAME`: Database name (default: `wiki`)
- `PORT`: API server port (default: `3000`)
- `SEEDING_ENABLED`: Auto-seed on startup (default: `true`)
- `DOCS_COUNT`: Number of documents to seed (default: `10000`)

## API Endpoints

### Create Document

```
POST /api/documents
Content-Type: application/json

{
  "title": "My Document",
  "content": "# Markdown content",
  "tags": ["mongodb", "guide"],
  "authorName": "Jane Doe",
  "authorEmail": "jane@example.com"
}

Response: 201 Created
{
  "_id": "...",
  "slug": "my-document",
  "title": "My Document",
  "content": "# Markdown content",
  "version": 1,
  "tags": ["mongodb", "guide"],
  "metadata": {
    "author": {"id": "user-123", "name": "Jane Doe", "email": "jane@example.com"},
    "createdAt": "2024-05-02T...",
    "updatedAt": "2024-05-02T...",
    "wordCount": 45
  },
  "revision_history": []
}
```

### Retrieve Document

```
GET /api/documents/:slug

Response: 200 OK
{document object with transformed author schema if needed}

Response: 404 Not Found
{if document doesn't exist}
```

### Update Document (with OCC)

```
PUT /api/documents/:slug
Content-Type: application/json

{
  "title": "Updated Title",
  "content": "Updated content",
  "version": 1
}

Response: 200 OK
{
  "_id": "...",
  "slug": "test-doc",
  "version": 2,
  "title": "Updated",
  "content": "New content"
}

Response: 409 Conflict
{
  "message": "Version conflict",
  "latest": {
    "_id": "...",
    "version": 2
  }
}
```

### Delete Document

```
DELETE /api/documents/:slug

Response: 204 No Content
```

### Search Documents

```
GET /api/search?q=mongodb&tags=guide,api-design

Response: 200 OK
[
  {document with score field},
  {document with score field},
  ...
]
```

### Most Edited Documents

```
GET /api/analytics/most-edited

Response: 200 OK
[
  {"_id": "...", "slug": "...", "title": "...", "editCount": 25},
  ...
]
```

### Tag Co-occurrence Analysis

```
GET /api/analytics/tag-cooccurrence

Response: 200 OK
[
  {"tags": ["mongodb", "api-design"], "count": 42},
  {"tags": ["nodejs", "javascript"], "count": 38},
  ...
]
```

## Database Schema

```javascript
{
  _id: ObjectId,
  slug: String (unique, indexed),
  title: String,
  content: String (text indexed),
  version: Number,
  tags: [String],
  metadata: {
    author: {
      id: String,
      name: String,
      email: String
    },
    createdAt: Date,
    updatedAt: Date,
    wordCount: Number
  },
  revision_history: [
    {
      version: Number,
      updatedAt: Date,
      authorId: String,
      contentDiff: String
    }
  ]
}
```

## Key Design Patterns

### Optimistic Concurrency Control (OCC)

Every document has a `version` field. Updates use atomic `findOneAndUpdate` with a version check:

```javascript
db.collection('documents').findOneAndUpdate(
  { slug: 'my-doc', version: 5 },
  { $set: {...}, $inc: { version: 1 } },
  { returnDocument: 'after' }
)
```

If version doesn't match, update fails and returns 409 Conflict with the latest document.

### Lazy Schema Migration

When reading documents, the API transforms old author format:

```javascript
// Old schema in DB: metadata.author = "Jane Doe"
// Returned to client: metadata.author = {id: null, name: "Jane Doe", email: null}
```

### Background Migration

Run the migration script to batch-update all old-schema documents:

```bash
npm run migrate
```

Processes documents in batches of 1,000 using `bulkWrite` for efficiency.

## File Structure

```
collab-doc-store-mongodb/
├── docker-compose.yml         # Docker composition setup
├── Dockerfile                 # Application container definition
├── package.json              # NPM dependencies
├── .env.example              # Environment template
├── .gitignore                # Git ignore rules
├── src/
│   ├── server.js            # Main Express API server
│   ├── db.js                # MongoDB connection & indexes
│   └── utils.js             # Helper functions
└── scripts/
    ├── seed.js              # Database seeding script
    └── migrate_author_schema.js  # Schema migration script
```

## Testing the Implementation

### Verify Database

```bash
docker exec collab-doc-store-mongo mongosh
# In mongosh:
> use wiki
> db.documents.countDocuments()
> db.documents.findOne()
```

### Test API

```bash
# Create a document
curl -X POST http://localhost:3000/api/documents \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Test Doc",
    "content": "Test content",
    "tags": ["test"],
    "authorName": "Test User"
  }'

# Retrieve it
curl http://localhost:3000/api/documents/test-doc

# Update with OCC
curl -X PUT http://localhost:3000/api/documents/test-doc \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Updated",
    "content": "New content",
    "version": 1
  }'

# Search
curl "http://localhost:3000/api/search?q=test&tags=test"

# Analytics
curl http://localhost:3000/api/analytics/most-edited
curl http://localhost:3000/api/analytics/tag-cooccurrence
```

## Production Considerations

- **Connection Pooling**: MongoDB driver handles connection pooling automatically
- **Indexing**: Ensure indexes on frequently queried fields (slug, tags)
- **Sharding**: For horizontal scaling, consider MongoDB sharding on `slug`
- **Backup**: Use MongoDB Atlas or configure regular backups
- **Monitoring**: Implement APM for performance tracking
- **Caching**: Add Redis caching layer for frequently accessed documents

## Error Handling

All endpoints return appropriate HTTP status codes:

- `200 OK`: Successful read
- `201 Created`: Document created
- `204 No Content`: Successful delete
- `400 Bad Request`: Invalid request data
- `404 Not Found`: Resource not found
- `409 Conflict`: Version conflict (update collision)
- `500 Internal Server Error`: Server error

## License

MIT
