import { request } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';

// This check is restricted to a local inbox and loopback server. It never
// sends a test sign-in to a hosted Auth project.
const origin = 'http://127.0.0.1:' + Number(process.env.LABS_PORT ?? 3000);
const mail = 'http://127.0.0.1:54324/api/v1';
// Never pass the environment file to an assertion. Failures print its contents.
const { SUPABASE_URL } = parseEnv(await readFile('apps/gateway/.env.local', 'utf8'));
if (SUPABASE_URL !== 'http://127.0.0.1:54321')
  throw new Error('API check requires local Supabase Auth.');
const login = await fetch(origin + '/login', { redirect: 'error' });
if (!login.ok || !(await login.text()).includes('<meta name="labs-local-inbox"'))
  throw new Error('API check requires the local gateway and test inbox.');
const context = await request.newContext({
  baseURL: origin,
  extraHTTPHeaders: { Origin: origin },
  maxRedirects: 0,
});
async function inbox(path) {
  const response = await fetch(mail + path, { redirect: 'error' });
  return response.json();
}
const email = 'contract-' + randomUUID() + '@example.gov';
const send = await context.post('/api/auth/code', { data: { email } });
assert.equal(send.status(), 200);
let token;
for (let i = 0; i < 25 && !token; i++) {
  const list = await inbox('/search?query=to:' + encodeURIComponent(email));
  if (list.messages?.length) {
    const message = await inbox('/message/' + list.messages[0].ID);
    token = message.Text.match(/\b\d{6}\b/)?.[0];
  }
  if (!token) await new Promise((resolve) => setTimeout(resolve, 200));
}
assert.ok(token, 'Sign-in message missing');
assert.equal((await context.post('/api/auth/verify', { data: { email, token } })).status(), 200);
const paths = [
  'agencies',
  'agencies/37/profile',
  'connections/ai:1',
  'documents',
  'documents/1651',
  'documents/1625/connections',
  'documents/1625/connections.csv',
  'documents/1651/pdf',
  'evaluation/1651/review',
  'extraction-status/1651',
  'extraction/1651',
  'goals',
  'goals/1087',
  'goals/1087/objective-match-counts',
  'measures',
  'measures/1065',
  'objectives',
  'objectives/2667',
  'objectives/3057/matches',
  'openapi.json',
  'plan-elements',
  'plan-elements/699',
  'plans',
  'plans/summary',
  'press-releases',
  'press-releases/sources',
  'press-releases/wins',
  'press-releases/753',
  'report-measures/1651',
  'search?q=arts',
  'search/catalog',
  'search/catalog/goal/1087/excerpts?q=arts&entity_type=goal',
  'themes',
  'themes/education',
  'win-impact',
];
const { operations } = JSON.parse(await readFile('apps/gateway/db/contract.json', 'utf8'));
const endpoints = operations.filter((o) => o.method === 'GET' && o.exposure !== 'internal');
assert.equal(paths.length, endpoints.length);
const failures = [];
try {
  for (const [i, path] of paths.entries()) {
    const prefix = '/api/' + path.split('?')[0];
    assert.match(
      prefix,
      new RegExp('^' + endpoints[i].server_path.replace(/\{[^}]+\}/g, '[^/]+') + '$'),
    );
    try {
      const opts = path.endsWith('/pdf') ? { headers: { Range: 'bytes=0-4' } } : {};
      const response = await context.get('/api/' + path, opts);
      assert.equal(
        response.status(),
        path.endsWith('/pdf') ? 206 : 200,
        path + ' HTTP ' + response.status(),
      );
      if (path.endsWith('/pdf')) assert.equal((await response.body()).toString(), '%PDF-');
      else if (path.endsWith('.csv')) assert.match(await response.text(), /^Goal Number,Goal,/);
      else {
        const data = await response.json();
        assert.ok(data);
        if (path === 'documents') assert.equal(data.total, 48);
        if (path === 'evaluation/1651/review') assert.equal(data.llm_goals.length, 6);
        if (path === 'search/catalog')
          assert.deepEqual(data.counts, {
            agencies: 25,
            plans: 27,
            goals: 100,
            objectives: 329,
            measures: 577,
            questions: 24,
            excerpts: 0,
          });
        if (path === 'press-releases') assert.ok(data.total >= 755);
        if (path === 'documents/1625/connections') assert.equal(data.total, 19);
      }
    } catch (e) {
      failures.push([path, e.message.slice(0, 140)]);
    }
  }
} finally {
  await context.post('/api/auth/logout');
  assert.equal((await context.get('/api/documents')).status(), 401);
  await context.dispose();
}
assert.deepEqual(failures, []);
console.log('Verified all ' + paths.length + ' Apex client reads and signed-out access.');
