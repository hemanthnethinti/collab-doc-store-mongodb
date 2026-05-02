const BASE = process.env.BASE || 'http://localhost:3000';

async function waitForAPI() {
  for (let i = 0; i < 10; i++) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) {
        return;
      }
    } catch {
      // Retry until the API is ready.
    }

    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  throw new Error('API not ready');
}

async function run() {
  await waitForAPI();

  const title = `Concurrent OCC Test ${Date.now()}`;
  const createBody = { title, content: 'Initial content', authorName: 'Tester' };

  let r = await fetch(`${BASE}/api/documents`, { method: 'POST', body: JSON.stringify(createBody), headers: { 'Content-Type': 'application/json' } });
  const created = await r.json();
  console.log('created', r.status, created.slug, 'version', created.version);

  const slug = created.slug;

  const updateBody = { title: `${title} - updated`, content: 'Updated content', version: created.version };

  // Send two concurrent updates with same version
  const [a, b] = await Promise.all([
    fetch(`${BASE}/api/documents/${slug}`, { method: 'PUT', body: JSON.stringify(updateBody), headers: { 'Content-Type': 'application/json' } }),
    fetch(`${BASE}/api/documents/${slug}`, { method: 'PUT', body: JSON.stringify(updateBody), headers: { 'Content-Type': 'application/json' } }),
  ]);

  const ra = { status: a.status, body: await a.text() };
  const rb = { status: b.status, body: await b.text() };

  console.log('Result A:', ra.status);
  console.log(ra.body);
  console.log('Result B:', rb.status);
  console.log(rb.body);

  const successCount = [ra, rb].filter(x => x.status >= 200 && x.status < 300).length;
  const conflictCount = [ra, rb].filter(x => x.status === 409).length;

  if (successCount === 1 && conflictCount === 1) {
    console.log('Concurrent OCC test passed');
    process.exit(0);
  }
  console.error('Concurrent OCC test failed (expected 1 success and 1 conflict)');
  process.exit(2);
}

run().catch(err => { console.error(err); process.exit(3); });
