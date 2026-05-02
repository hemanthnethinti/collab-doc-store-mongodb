require('dotenv').config();
const { connectDatabase, getDatabase, closeDatabase } = require('../src/db.js');
const { generateSlug, calculateWordCount } = require('../src/utils.js');

// Sample data for generating realistic documents
const sampleTopics = [
  'MongoDB', 'Express.js', 'React', 'Node.js', 'Docker', 'Kubernetes',
  'GraphQL', 'REST API', 'Database Design', 'Scalability', 'Performance',
  'Security', 'Testing', 'DevOps', 'Microservices', 'Authentication',
  'Authorization', 'Caching', 'Load Balancing', 'Monitoring',
];

const sampleTags = [
  'mongodb', 'nodejs', 'javascript', 'database', 'api-design',
  'guide', 'tutorial', 'best-practices', 'architecture', 'performance',
  'security', 'testing', 'devops', 'docker', 'kubernetes',
];

const sampleAuthors = [
  { name: 'Alice Johnson', email: 'alice@example.com' },
  { name: 'Bob Smith', email: 'bob@example.com' },
  { name: 'Charlie Brown', email: 'charlie@example.com' },
  { name: 'Diana Prince', email: 'diana@example.com' },
  { name: 'Evan Wright', email: 'evan@example.com' },
];

// Generate random content
function generateContent() {
  const sections = Math.floor(Math.random() * 5) + 2;
  let content = '';
  
  for (let i = 0; i < sections; i++) {
    content += `## Section ${i + 1}\n\n`;
    const paragraphs = Math.floor(Math.random() * 3) + 1;
    for (let j = 0; j < paragraphs; j++) {
      content += `This is paragraph ${j + 1} with important information about the topic. `;
      content += `It contains relevant details that help users understand the concept better. `;
      content += `The content is structured for easy reading and comprehension.\n\n`;
    }
  }
  
  return content;
}

// Generate random tags
function generateTags() {
  const count = Math.floor(Math.random() * 4) + 1;
  const tags = [];
  const shuffled = [...sampleTags].sort(() => Math.random() - 0.5);
  
  for (let i = 0; i < count; i++) {
    if (shuffled[i]) tags.push(shuffled[i]);
  }
  
  return tags;
}

// Get random author
function getRandomAuthor() {
  return sampleAuthors[Math.floor(Math.random() * sampleAuthors.length)];
}

// Create a single document
function createDocument(index) {
  const topic = sampleTopics[index % sampleTopics.length];
  const title = `${topic} - Guide ${Math.floor(index / sampleTopics.length) + 1}`;
  const slug = generateSlug(title);
  const content = generateContent();
  const author = getRandomAuthor();
  const now = new Date();
  
  // 10% of documents use old author schema
  const useOldSchema = Math.random() < 0.1;
  
  const revisions = [];
  for (let i = 1; i <= Math.floor(Math.random() * 20) + 1; i++) {
    revisions.push({
      version: i,
      updatedAt: new Date(now.getTime() - Math.random() * 86400000 * 30),
      authorId: author.name,
      contentDiff: `Revision ${i}: Updated content`,
    });
  }
  
  const document = {
    slug,
    title,
    content,
    version: revisions.length || 1,
    tags: generateTags(),
    metadata: {
      author: useOldSchema ? author.name : {
        id: `user-${Math.floor(Math.random() * 1000)}`,
        name: author.name,
        email: author.email,
      },
      createdAt: new Date(now.getTime() - Math.random() * 86400000 * 365),
      updatedAt: now,
      wordCount: calculateWordCount(content),
    },
    revision_history: revisions.length > 0 ? revisions.slice(-20) : [],
  };
  
  return document;
}

async function seedDatabase(isStandalone = true) {
  try {
    await connectDatabase();
    const db = getDatabase();
    const collection = db.collection('documents');
    
    // Check if collection already has documents
    const count = await collection.countDocuments();
    if (count > 0) {
      console.log(`Database already seeded with ${count} documents. Skipping seeding.`);
      if (isStandalone) {
        await closeDatabase();
        process.exit(0);
      }
      return;
    }
    
    console.log('Starting database seeding...');
    
    const docsCount = parseInt(process.env.DOCS_COUNT || '10000', 10);
    const batchSize = 100;
    let inserted = 0;
    
    for (let i = 0; i < docsCount; i += batchSize) {
      const batch = [];
      const remaining = Math.min(batchSize, docsCount - i);
      
      for (let j = 0; j < remaining; j++) {
        batch.push(createDocument(i + j));
      }
      
      const result = await collection.insertMany(batch);
      inserted += result.insertedCount;
      
      if ((i + batchSize) % 1000 === 0 || i + batchSize >= docsCount) {
        console.log(`Inserted ${inserted}/${docsCount} documents...`);
      }
    }
    
    console.log(`✓ Seeding complete! Inserted ${inserted} documents.`);
    
    // Verify indexes
    const indexes = await collection.listIndexes().toArray();
    console.log(`✓ Indexes created: ${indexes.length}`);
    indexes.forEach(idx => {
      console.log(`  - ${JSON.stringify(idx.key)}`);
    });
    
    if (isStandalone) {
      await closeDatabase();
      process.exit(0);
    }
  } catch (err) {
    console.error('Seeding failed:', err);
    if (isStandalone) {
      await closeDatabase();
      process.exit(1);
    } else {
      throw err;
    }
  }
}

// Export for use in server.js
module.exports = { seedDatabase };

// Run standalone if this script is executed directly
if (require.main === module) {
  seedDatabase(true);
}
