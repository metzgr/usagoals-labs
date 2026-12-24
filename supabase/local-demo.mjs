// Setup only. The gateway has a publishable key and a dummy account password.
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { parseEnv } from 'node:util';

const { createClient } = createRequire(new URL('../apps/gateway/package.json', import.meta.url))(
  '@supabase/supabase-js',
);
export const localUrl = 'http://127.0.0.1:54321';
const email = 'demo-admin@example.gov';
export class SetupError extends Error {}

function client(key) {
  return createClient(localUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, redirect: 'error' }) },
  }).auth;
}

export async function configureDemo(status, current, save) {
  const { API_URL, PUBLISHABLE_KEY, SERVICE_ROLE_KEY } = status;
  if (API_URL !== localUrl || !/^sb_publishable_[\w-]+$/.test(PUBLISHABLE_KEY))
    throw new SetupError('Unexpected local Supabase settings.');

  const existing = parseEnv(current);
  const password = existing.LOCAL_DEMO_PASSWORD || randomBytes(32).toString('base64url');
  const settings = {
    SUPABASE_URL: localUrl,
    SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
    LOCAL_DEMO_PASSWORD: password,
  };
  let next = current;
  for (const [name, value] of Object.entries(settings)) {
    if (existing[name] === value) continue;
    const line = name + '=' + value;
    if (name in existing) next = next.replace(new RegExp('^' + name + '=.*$', 'gm'), line);
    else next += (next && !next.endsWith('\n') ? '\n' : '') + line + '\n';
  }
  const parsed = parseEnv(next);
  if (Object.entries({ ...existing, ...settings }).some(([name, value]) => parsed[name] !== value))
    throw new SetupError('Cannot safely update the local gateway environment.');

  if (existing.LOCAL_DEMO_PASSWORD) {
    const auth = client(PUBLISHABLE_KEY);
    const { error } = await auth.signInWithPassword({ email, password });
    if (!error) {
      await auth.signOut({ scope: 'local' });
      return save(next);
    }
    if (error.code !== 'invalid_credentials')
      throw new SetupError('Could not verify the local demo account. Retry after checking Auth.');
  }

  // A fresh stack or a local database reset needs a new user. Never reset an
  // existing user's password, even if the saved password is missing or stale.
  if (!SERVICE_ROLE_KEY) throw new SetupError('Local Supabase setup key unavailable.');
  const { error } = await client(SERVICE_ROLE_KEY).admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error)
    throw new SetupError(
      'Could not create the local demo account. Existing accounts were preserved.',
    );
  await save(next);
}
