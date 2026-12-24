import { rename } from 'node:fs/promises';
import { Client } from 'pg';
import { lakebaseConfig } from '../../web/db/connection';
import { stage, assert } from './catalog';
import { cache, download } from './public';

import { activate } from './releases';

async function run() {
  const task = process.argv[2];
  if (task === 'download' || task === 'refresh') {
    if (task === 'refresh') await rename(cache, cache + '-' + Date.now());
    await download();
    return;
  }
  if (task === 'stage') {
    console.log((await stage()).manifest);
    return;
  }
  assert(
    ['publish', 'verify', 'rollback'].includes(task),
    'Use download, refresh, stage, publish, verify or rollback',
  );
  const data = task === 'publish' ? await stage() : null;
  const db = new Client(lakebaseConfig(task !== 'verify'));
  try {
    await db.connect();
    console.log(await activate(db, task, data));
  } finally {
    await db.end();
  }
}
run().catch((e) => {
  console.error('Catalog task failed', e.code || e.message, e.constraint || '');
  process.exitCode = 1;
});
