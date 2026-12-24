import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import type { ClientConfig } from 'pg';

const run = promisify(execFile);

const connection = z.object({
  LAKEBASE_PROFILE: z.string().min(1),
  LAKEBASE_ENDPOINT: z.string().regex(/^projects\/[\w-]+\/branches\/[\w-]+\/endpoints\/[\w-]+$/),
  LAKEBASE_HOST: z.string().regex(/^[\w-]+\.database\.[\w-]+\.cloud\.databricks\.com$/),
  LAKEBASE_DATABASE: z.string().min(1),
  LAKEBASE_USER: z.string().min(1),
});

// A new short-lived credential for each physical connection. Never pass a token
// through command line arguments, Next.js props, a checked-in file or logs.
export function lakebaseConfig(writable = false): ClientConfig {
  const env = connection.parse(process.env);
  const local = join(homedir(), '.local/share/usagoals/bin/databricks');
  const cli = existsSync(local) ? local : 'databricks';
  return {
    host: env.LAKEBASE_HOST,
    port: 5432,
    database: env.LAKEBASE_DATABASE,
    user: env.LAKEBASE_USER,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 30000,
    application_name: 'usagoals-labs',
    options: writable ? undefined : '-c default_transaction_read_only=on',
    async password() {
      try {
        const { stdout } = await run(
          cli,
          [
            'postgres',
            'generate-database-credential',
            env.LAKEBASE_ENDPOINT,
            '--profile',
            env.LAKEBASE_PROFILE,
            '--output',
            'json',
          ],
          { timeout: 20000 },
        );
        return z.object({ token: z.string().min(1) }).parse(JSON.parse(stdout)).token;
      } catch {
        throw new Error('Lakebase authentication failed. Renew the named Databricks CLI login.');
      }
    },
  };
}
