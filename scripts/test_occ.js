const BASE = process.env.BASE || 'http://localhost:3000';

async function run() {
  console.log('Health check...');
  let r = await fetch(`${BASE}/health`);
  console.log('health status', r.status);
  console.log(await r.text());

  const title = `OCC Test Doc ${Date.now()}`;
  const createBody = { title, content: 'Initial content', authorName: 'Tester', authorEmail: 't@example.com' };
  console.log('Creating document...');
  r = await fetch(`${BASE}/api/documents`, { method: 'POST', body: JSON.stringify(createBody), headers: { 'Content-Type': 'application/json' } });
  const created = await r.json();
  console.log('create status', r.status);
  console.log(created);
  if (!created.slug) process.exit(1);

  const slug = created.slug;

  // Refresh latest version before attempting update to avoid racing with other ops
  console.log('Fetching latest document before update...');
  r = await fetch(`${BASE}/api/documents/${slug}`);
  const latest = await r.json();
  console.log('latest version', latest.version);

  // Successful update using the current latest version
  console.log('Performing successful update (matching latest version)...');
  const updateBody = { title: `${title} - updated`, content: 'Updated content', version: latest.version, tags: ['occ-test'] };
  r = await fetch(`${BASE}/api/documents/${slug}`, { method: 'PUT', body: JSON.stringify(updateBody), headers: { 'Content-Type': 'application/json' } });
  const updated = await r.json();
  console.log('update status', r.status);
  console.log(updated);
  if (r.status < 200 || r.status >= 300) process.exit(2);

  // Stale update using previous version (latest.version)
  console.log('Performing stale update (expect 409)...');
  const staleBody = { title: `${title} - stale`, content: 'Stale content', version: latest.version, tags: [] };
  r = await fetch(`${BASE}/api/documents/${slug}`, { method: 'PUT', body: JSON.stringify(staleBody), headers: { 'Content-Type': 'application/json' } });
  const staleRespText = await r.text();
  console.log('stale status', r.status);
  console.log(staleRespText);
  if (r.status === 409) {
    console.log('Conflict confirmed (409)');
    process.exit(0);
  } else {
    console.error('Unexpected status for stale update');
    process.exit(3);
  }
}

run().catch(err => { console.error(err); process.exit(4); });
