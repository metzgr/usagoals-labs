import { readFile } from 'node:fs/promises';
import { deepStrictEqual, match, rejects } from 'node:assert/strict';
import { Client } from 'pg';
import { seed } from './seed';
import { verifyDemo } from './verify';

async function check() {
  const host = process.argv[2];
  match(host, /^\/tmp\/usagoals-pg\.[A-Za-z0-9]+$/);
  const db = new Client({ host, user: 'tester', database: 'postgres', port: 5432, ssl: false });
  try {
    await db.connect();
    await db.query('BEGIN');
    await db.query(await readFile('db/schema.sql', 'utf8'));
    await seed(db);
    deepStrictEqual(await seed(db), {
      entities: 0,
      entityTopics: 0,
      updates: 0,
      updateEntities: 0,
    });
    console.log('PostgreSQL round trip', await verifyDemo(db));
    await db.query(
      "INSERT INTO usagoals.entities(id,kind,title,summary) VALUES ('test','topic','test','test')",
    );
    await rejects(seed(db), /sample|empty catalog/i);
    await db.query('ROLLBACK');
  } finally {
    await db.end();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
