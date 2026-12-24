import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { lakebaseConfig } from './connection';
import { seed } from './seed';
import { verifyDemo } from './verify';

async function main() {
  const task = process.argv[2];
  if (!['check', 'init', 'seed', 'verify'].includes(task))
    throw new Error('Use check, init, seed or verify.');
  const writable = task === 'init' || task === 'seed';
  const client = new Client(lakebaseConfig(writable));
  try {
    await client.connect();
    const {
      rows: [row],
    } = await client.query(`
   SELECT current_setting('server_version') AS version,
          to_regnamespace('usagoals') IS NOT NULL AS initialized,
          current_setting('transaction_read_only') AS read_only,
          (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls
  `);
    console.log('Lakebase', row);
    if (!row.tls || (!writable && row.read_only !== 'on'))
      throw new Error('Unexpected connection settings.');
    if (task === 'check') return;
    if (task === 'verify') {
      console.log('Verified demo', await verifyDemo(client));
      return;
    }
    if (task === 'init' && row.initialized)
      throw new Error('Schema usagoals already exists. No changes made.');
    await client.query('BEGIN');
    try {
      await client.query("SET LOCAL lock_timeout = '5s'");
      if (task === 'init') await client.query(await readFile('db/schema.sql', 'utf8'));
      const result = task === 'seed' ? await seed(client) : null;
      if (result) await verifyDemo(client);
      await client.query('COMMIT');
      console.log(result ?? 'Created usagoals schema.');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  } finally {
    await client.end();
  }
}
main().catch((error) => {
  console.error('Database task failed:', error.code || 'Check connection and CLI login.');
  process.exitCode = 1;
});
