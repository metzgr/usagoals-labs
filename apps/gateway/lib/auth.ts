import 'server-only';

import { createServerClient } from '@supabase/ssr';
import type { AuthError, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { localAdminEmail } from './local-demo';

// Keep this in sync with the before-user-created hook in supabase/migrations.
const govAddress =
  /^[a-z0-9_%+-]+(?:[.][a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?[.])+gov$/;
const cookieName = 'usagoals-auth';

function govEmail(value: unknown) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && email.indexOf('@') <= 64 && govAddress.test(email) ? email : null;
}

function verifiedAddress(user: User | null) {
  return user?.email_confirmed_at && !user.is_anonymous ? govEmail(user.email) : null;
}

function json(body: object, status = 200) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  if (status === 429) headers.set('Retry-After', '60');
  return Response.json(body, { status, headers });
}

const unavailable = () =>
  json(
    {
      error: 'Sign-in is temporarily unavailable.',
      authenticated: false,
      authentication_enabled: true,
    },
    503,
  );

function sameOrigin(request: Request) {
  const url = new URL(request.url);
  // Next can normalize a loopback hostname in request.url. The browser's Host
  // header preserves the actual origin used by localhost and 127.0.0.1.
  const expected =
    process.env.GATEWAY_ORIGIN || url.protocol + '//' + (request.headers.get('host') || url.host);
  const site = request.headers.get('sec-fetch-site');
  return (!site || site === 'same-origin') && request.headers.get('origin') === expected;
}

async function authClient(request: Request) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Missing Supabase Auth configuration');
  const jar = await cookies();
  const secure = new URL(process.env.GATEWAY_ORIGIN || request.url).protocol === 'https:';
  return createServerClient(url, key, {
    cookieOptions: { name: cookieName, httpOnly: true, secure, sameSite: 'lax', path: '/' },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (changes) => {
        for (const { name, value, options } of changes) jar.set(name, value, options);
      },
    },
  }).auth;
}

function serviceFailure(error: AuthError) {
  return !error.status || error.status >= 500 || error.status === 429;
}

function authFailure(error: AuthError, message: string) {
  if (error.status === 429) return json({ error: 'Please wait before trying again.' }, 429);
  return serviceFailure(error) ? unavailable() : json({ error: message }, 400);
}

// Always ask Auth for the current user. Cookie contents alone cannot authorize a request.
async function checkSession(request: Request): Promise<string | Response> {
  try {
    const auth = await authClient(request);
    const { data, error } = await auth.getUser();
    if (error && serviceFailure(error)) return unavailable();
    const address = error ? null : verifiedAddress(data.user);
    if (address) return address;
    return json({ error: 'Please sign in with a verified .gov email address.' }, 401);
  } catch {
    return unavailable();
  }
}

export async function requireUser(request: Request): Promise<Response | null> {
  const result = await checkSession(request);
  return typeof result === 'string' ? null : result;
}

export async function authRoute(request: Request): Promise<Response> {
  const route = new URL(request.url).pathname;
  if (route === '/api/auth/me') {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
    const session = await checkSession(request);
    if (typeof session !== 'string' && session.status === 503) return session;
    return json({
      authenticated: typeof session === 'string',
      authentication_enabled: true,
      team:
        session === localAdminEmail(request)
          ? {
              role: 'team_admin',
              organization: 'General Services Administration',
              name: 'Performance Management',
            }
          : undefined,
    });
  }
  if (!['/api/auth/code', '/api/auth/verify', '/api/auth/logout'].includes(route))
    return json({ error: 'Not found.' }, 404);
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  if (!sameOrigin(request)) return json({ error: 'Use this site to sign in or out.' }, 403);

  try {
    if (route === '/api/auth/logout') {
      const auth = await authClient(request);
      const { error } = await auth.signOut({ scope: 'local' });
      if (error && serviceFailure(error)) return unavailable();
      return json({ ok: true });
    }

    if (
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
    )
      return json({ error: 'Send a JSON request.' }, 415);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.email !== 'string') return json({ error: 'Enter your email.' }, 400);
    const email = govEmail(body.email);
    if (!email) return json({ error: 'Use a valid .gov email address.' }, 403);

    if (route === '/api/auth/code') {
      const auth = await authClient(request);
      const { error } = await auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      return error ? authFailure(error, 'Could not request a sign-in code.') : json({ ok: true });
    }

    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!/^[0-9]{6,10}$/.test(token))
      return json({ error: 'Enter the code from your email.' }, 400);
    const auth = await authClient(request);
    const { data, error } = await auth.verifyOtp({ type: 'email', email, token });
    if (error) return authFailure(error, 'That code is incorrect or has expired.');
    if (!data.session || verifiedAddress(data.user) !== email) {
      if (data.session) await auth.signOut({ scope: 'local' });
      return json({ error: 'A verified .gov email is required.' }, 403);
    }
    return json({ ok: true });
  } catch {
    return unavailable();
  }
}
