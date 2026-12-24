import { Client } from 'pg';
import assert from 'node:assert/strict';
import { stage } from './catalog';
import { digest } from './public';
import { activate } from './releases';

async function test() {
  const host = process.argv[2];
  assert.match(host, /^\/tmp\/labs-pg\.[a-zA-Z0-9]+$/);
  const db = new Client({ host, user: 'tester', database: 'postgres' });
  const data = await stage();
  await db.connect();
  const live = async () =>
    (await db.query('SELECT release FROM apex_catalog.live')).rows[0].release;
  try {
    assert.ok((await activate(db, 'publish', data)).changed);
    assert.equal((await activate(db, 'publish', data)).changed, false);
    const next = { ...data, release: digest(data.release) };
    await assert.rejects(activate(db, 'publish', { ...next, articles: next.articles.slice(1) }));
    assert.equal(await live(), data.release);
    await activate(db, 'publish', next);
    assert.equal(await live(), next.release);
    const { rows } = await db.query(`
      SELECT count(*)::int AS records, count(DISTINCT target_id)::int AS identities
      FROM apex_catalog.nodes`);
    assert.equal(rows[0].records, data.nodes.length * 2);
    assert.equal(rows[0].identities, data.nodes.length);
    await activate(db, 'rollback', null);
    assert.equal(await live(), data.release);
    await activate(db, 'rollback', null);
    assert.equal(await live(), next.release);
    console.log('Verified idempotence, rejection of incomplete data, stable targets and rollback.');
  } finally {
    await db.end();
  }
}
test().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
