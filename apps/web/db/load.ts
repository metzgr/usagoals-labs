import 'server-only';
import { Pool } from 'pg';
import { lakebaseConfig } from './connection';
import { readCatalog } from './read';

let pool: Pool | undefined;
export async function loadCatalog() {
  if (!pool) {
    pool = new Pool({
      ...lakebaseConfig(),
      max: 3,
      idleTimeoutMillis: 30000,
      maxLifetimeSeconds: 2700,
    });
    pool.on('error', () => console.error('An idle Lakebase connection closed.'));
  }
  return readCatalog(pool);
}
