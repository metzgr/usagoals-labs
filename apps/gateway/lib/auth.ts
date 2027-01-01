import 'server-only';

import { createServerClient } from '@supabase/ssr';
import type { AuthError, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { localAdminEmail } from './local-demo';

// Keep this in sync with the before-user-created hook in supabase/migrations.
const govAddress =
  /^[a-z0-9_%+-]+(?:[.][a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?[.])+gov$/;
const cookieName = 'usagoals-auth';
const rememberName = 'usagoals-remember';
const rememberSeconds = 30 * 24 * 60 * 60;
const invalidCredentials = 'The email or password is incorrect.';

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
  const flags = { httpOnly: true, secure, sameSite: 'lax', path: '/' } as const;
  const current = new Map(jar.getAll().map(({ name, value }) => [name, value]));
  const remembered = current.get(rememberName) === '1';
  // Supabase emits cookies as soon as it verifies a code. Stage them until
  // address checks and any requested password change have also succeeded.
  const pending = new Map<string, string>();
  const auth = createServerClient(url, key, {
    cookieOptions: { name: cookieName, ...flags },
    cookies: {
      getAll: () => Array.from(current, ([name, value]) => ({ name, value })),
      setAll: (changes) => {
        for (const { name, value, options } of changes) {
          const remove = !value || options.maxAge === 0;
          if (remove) current.delete(name);
          else current.set(name, value);
          // Manual email codes have no redirect. Only publish the session
          // and its chunks, keeping PKCE verifiers inside this request.
          if (name === cookieName || name.startsWith(cookieName + '.'))
            pending.set(name, remove ? '' : value);
        }
      },
    },
  }).auth;

  // HTTP requests omit cookie expiry, so keep an HttpOnly preference for
  // token refresh. It never determines identity or grants access.
  function commit(remember = remembered) {
    if (!pending.size) return;
    const lifetime = remember ? { ...flags, maxAge: rememberSeconds } : flags;
    const expired = { ...flags, maxAge: 0 };
    let active = false;
    for (const [name, value] of pending) {
      jar.set(name, value, value ? lifetime : expired);
      active ||= !!value;
    }
    if (active && remember) jar.set(rememberName, '1', lifetime);
    else if (remembered) jar.set(rememberName, '', expired);
  }
  return { auth, commit };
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
    const { auth, commit } = await authClient(request);
    const { data, error } = await auth.getUser();
    if (error && serviceFailure(error)) return unavailable();
    commit();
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

type SignIn = { password: string; remember: boolean } | { token: string; password?: string };

async function signIn(request: Request, email: string, input: SignIn) {
  const { auth, commit } = await authClient(request);
  const otp = 'token' in input;
  const { data, error } = otp
    ? await auth.verifyOtp({ type: 'email', email, token: input.token })
    : await auth.signInWithPassword({ email, password: input.password });
  if (error)
    return authFailure(error, otp ? 'That code is incorrect or has expired.' : invalidCredentials);
  if (!data.session) return json({ error: invalidCredentials }, 400);

  let accepted = false;
  try {
    if (verifiedAddress(data.user) !== email)
      return json({ error: 'A verified .gov email is required.' }, 403);
    if (otp && input.password !== undefined) {
      const updated = await auth.updateUser({ password: input.password });
      if (updated.error) {
        if (
          updated.error.status === 422 ||
          updated.error.code === 'weak_password' ||
          updated.error.code === 'same_password'
        )
          return json({ error: 'Choose a different password and request a new code.' }, 422);
        return authFailure(updated.error, 'Could not change your password. Request a new code.');
      }
      if (verifiedAddress(updated.data.user) !== email) return unavailable();
    }
    commit(!otp && input.remember);
    accepted = true;
    return json({ ok: true });
  } finally {
    if (!accepted) await auth.signOut({ scope: 'local' });
  }
}

function accountLabel(email: string) {
  const parts = email.split(/[+@]/, 1)[0].match(/[a-z0-9]+/g);
  if (!parts) return { displayName: 'Account' };
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return {
    displayName: parts.map((part) => part[0].toUpperCase() + part.slice(1)).join(' '),
    initials: (parts[0][0] + last).toUpperCase(),
  };
}

export async function authRoute(request: Request): Promise<Response> {
  const route = new URL(request.url).pathname;
  if (route === '/api/auth/me') {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
    const session = await checkSession(request);
    if (typeof session !== 'string' && session.status === 503) return session;
    if (typeof session !== 'string') {
      return json({ authenticated: false, authentication_enabled: true });
    }
    const demo = session === localAdminEmail(request);
    return json({
      authenticated: true,
      authentication_enabled: true,
      ...(demo ? { displayName: 'Ivan Metzger', initials: 'IM' } : accountLabel(session)),
      team: demo
        ? {
            role: 'team_admin',
            organization: 'General Services Administration',
            name: 'Performance Management',
          }
        : undefined,
    });
  }
  if (
    ![
      '/api/auth/code',
      '/api/auth/verify',
      '/api/auth/password',
      '/api/auth/demo',
      '/api/auth/logout',
    ].includes(route)
  )
    return json({ error: 'Not found.' }, 404);
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  if (!sameOrigin(request)) return json({ error: 'Use this site to sign in or out.' }, 403);

  try {
    if (route === '/api/auth/logout') {
      const { auth, commit } = await authClient(request);
      const { error } = await auth.signOut({ scope: 'local' });
      if (error && serviceFailure(error)) return unavailable();
      commit(false);
      return json({ ok: true });
    }

    if (
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
    )
      return json({ error: 'Send a JSON request.' }, 415);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return json({ error: 'Invalid request.' }, 400);
    const demo = localAdminEmail(request);
    if (route === '/api/auth/demo') {
      if (!demo) return json({ error: 'Not found.' }, 404);
      if (Object.keys(body).length) return json({ error: 'Invalid request.' }, 400);
      const password = process.env.LOCAL_DEMO_PASSWORD;
      if (!password) return unavailable();
      return await signIn(request, demo, { password, remember: false });
    }
    if (typeof body.email !== 'string') return json({ error: 'Enter your email.' }, 400);
    const email = govEmail(body.email);
    if (!email) return json({ error: 'Use a valid .gov email address.' }, 403);

    if (route === '/api/auth/password') {
      if (
        typeof body.password !== 'string' ||
        !body.password ||
        typeof body.remember !== 'boolean' ||
        Object.keys(body).some((key) => !['email', 'password', 'remember'].includes(key))
      )
        return json({ error: invalidCredentials }, 400);
      return await signIn(request, email, { password: body.password, remember: body.remember });
    }
    if (email === demo && (body.create === false || body.password !== undefined))
      return json({ error: 'Use the local demo sign-in for this account.' }, 403);

    if (route === '/api/auth/code') {
      if (body.create !== undefined && typeof body.create !== 'boolean')
        return json({ error: 'Invalid request.' }, 400);
      const { auth, commit } = await authClient(request);
      const { error } = await auth.signInWithOtp({
        email,
        options: { shouldCreateUser: body.create ?? true },
      });
      // Do not reveal whether the address has an account during recovery.
      if (
        body.create === false &&
        error &&
        !serviceFailure(error) &&
        ['otp_disabled', 'signup_disabled', 'user_not_found'].includes(error.code ?? '')
      )
        return json({ ok: true });
      if (!error) commit();
      return error ? authFailure(error, 'Could not request a sign-in code.') : json({ ok: true });
    }

    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!/^[0-9]{6,10}$/.test(token))
      return json({ error: 'Enter the code from your email.' }, 400);
    const password = body.password;
    if (
      password !== undefined &&
      (typeof password !== 'string' || Buffer.byteLength(password) > 72 || [...password].length < 8)
    )
      return json({ error: 'Use at least 8 characters and at most 72 UTF-8 bytes.' }, 422);
    return await signIn(request, email, { token, password });
  } catch {
    return unavailable();
  }
}
