import type { CookieMethodsServer, CookieOptions } from '@supabase/ssr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authRoute, requireUser } from './auth';
import { frontend } from './media';

const auth = vi.hoisted(() => ({
  signInWithOtp: vi.fn(),
  signInWithPassword: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
}));
const jar = vi.hoisted(() => ({
  getAll: vi.fn<() => { name: string; value: string }[]>(() => []),
  set: vi.fn<(name: string, value: string, options: CookieOptions) => void>(),
}));
const client = vi.hoisted(() =>
  vi.fn<
    (url: string, key: string, options: { cookies: CookieMethodsServer }) => { auth: typeof auth }
  >(() => ({ auth })),
);
vi.mock('server-only', () => ({}));
vi.mock('node:fs/promises', () => ({
  readFile: async () => Buffer.from('<html><head></head></html>'),
}));
vi.mock('next/headers', () => ({ cookies: async () => jar }));
vi.mock('@supabase/ssr', () => ({ createServerClient: client }));

const origin = 'http://127.0.0.1:3000';
const email = 'worker@team.example.gov';
const user = { email, email_confirmed_at: '2026-12-01T00:00:00Z' };
const admin = { ...user, email: 'demo-admin@example.gov' };
const token = '123456';
const password = '  test password  ';
const remembered = { name: 'usagoals-remember', value: '1' };
const me = new Request(origin + '/api/auth/me');
function post(route: string, body: object = {}, requestOrigin = origin) {
  return new Request(origin + '/api/auth/' + route, {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function setSession(value = 'signed-in', name = 'usagoals-auth') {
  const { cookies } = client.mock.calls.at(-1)![2];
  await cookies.setAll!([{ name, value, options: { maxAge: value ? 34560000 : 0 } }]);
}

function sessionFor(account = user) {
  return async () => {
    await setSession();
    return { data: { session: {}, user: account }, error: null };
  };
}

function expectSessionCookie() {
  expect(jar.set).toHaveBeenCalledWith('usagoals-auth', 'signed-in', {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: false,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  jar.getAll.mockReturnValue([]);
  auth.signOut.mockResolvedValue({ error: null });
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'public-test');
  vi.stubEnv('LOCAL_DEMO_PASSWORD', 'local-test-secret');
  vi.stubEnv('GATEWAY_ORIGIN', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('local team administrator', () => {
  const normal = { authenticated: true, authentication_enabled: true };

  it.each(['127.0.0.1:3000', 'localhost:3000', '[::1]:3000'])(
    'provides the same local sign-in hint and team for %s',
    async (host) => {
      const headers = { host };
      vi.stubEnv('GATEWAY_ORIGIN', 'http://' + host);
      const login = await frontend(new Request(origin + '/login', { headers }));
      expect(await login.text()).toContain(
        '<meta name="labs-local-inbox" content="demo-admin@example.gov">',
      );
      expect(
        await (await frontend(new Request(origin + '/explore', { headers }))).text(),
      ).not.toContain('labs-local-inbox');
      auth.getUser.mockResolvedValue({ data: { user: admin }, error: null });
      const result = await authRoute(new Request(me, { headers }));
      expect(await result.json()).toEqual({
        ...normal,
        displayName: 'Ivan Metzger',
        initials: 'IM',
        team: {
          role: 'team_admin',
          organization: 'General Services Administration',
          name: 'Performance Management',
        },
      });
      expect(auth.getUser).toHaveBeenCalledTimes(1);
      expect(result.headers.get('cache-control')).toContain('no-store');
      expect(await requireUser(me)).toBeNull();
    },
  );

  it.each([
    { base: 'https://labs.example.gov' },
    { host: 'localhost.example.gov' },
    { host: '192.168.0.1:3000' },
    { forwarded: 'labs.example.gov' },
    { canonical: 'https://labs.example.gov' },
    { canonical: 'https://localhost@labs.example.gov' },
    { supabase: 'https://project.supabase.co' },
  ])(
    'suppresses both the hint and the team outside the local stack %o',
    async ({
      base,
      host,
      forwarded,
      canonical,
      supabase,
    }: {
      base?: string;
      host?: string;
      forwarded?: string;
      canonical?: string;
      supabase?: string;
    }) => {
      if (canonical) vi.stubEnv('GATEWAY_ORIGIN', canonical);
      if (supabase) vi.stubEnv('SUPABASE_URL', supabase);
      const headers = {
        host: host ?? 'localhost:3000',
        'x-forwarded-host': forwarded ?? '127.0.0.1:3000',
      };
      const login = await frontend(new Request((base ?? origin) + '/login', { headers }));
      expect(await login.text()).not.toContain('labs-local-inbox');
      auth.getUser.mockResolvedValue({ data: { user: admin }, error: null });
      const result = await authRoute(new Request((base ?? origin) + '/api/auth/me', { headers }));
      expect(await result.json()).toEqual({ ...normal, displayName: 'Demo Admin', initials: 'DA' });
      const url = new URL((base ?? origin) + '/api/auth/demo');
      const demo = new Request(url, {
        method: 'POST',
        headers: {
          ...headers,
          origin: canonical || url.protocol + '//' + headers.host,
          'content-type': 'application/json',
        },
        body: '{}',
      });
      expect((await authRoute(demo)).status).toBe(404);
      expect(auth.signInWithPassword).not.toHaveBeenCalled();
    },
  );

  it('fails closed when the configured origin is not a URL', async () => {
    vi.stubEnv('GATEWAY_ORIGIN', 'not an origin');
    const login = await frontend(new Request(origin + '/login'));
    expect(await login.text()).not.toContain('labs-local-inbox');
    auth.getUser.mockResolvedValue({ data: { user: admin }, error: null });
    const result = await authRoute(me);
    expect(result.status).toBe(503);
    expect(await result.json()).not.toHaveProperty('team');
  });

  it('uses the dedicated local credentials and never persists demo sessions', async () => {
    jar.getAll.mockReturnValue([remembered]);
    auth.signInWithPassword.mockImplementationOnce(sessionFor(admin));
    const response = await authRoute(post('demo'));
    expect(await response.json()).toEqual({ ok: true });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: admin.email,
      password: 'local-test-secret',
    });
    expectSessionCookie();
    expect(jar.set).toHaveBeenCalledWith(
      remembered.name,
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it('rejects demo overrides and fails closed without the configured credential', async () => {
    for (const body of [{ email }, { password }, { remember: true }, { role: 'team_admin' }]) {
      expect((await authRoute(post('demo', body))).status).toBe(400);
    }
    vi.stubEnv('LOCAL_DEMO_PASSWORD', '');
    expect((await authRoute(post('demo'))).status).toBe(503);
    expect(client).not.toHaveBeenCalled();
  });

  it('protects the reserved demo password only on the local stack', async () => {
    const recovery = { email: admin.email, create: false };
    const reset = { email: admin.email.toUpperCase(), token, password };
    expect((await authRoute(post('code', recovery))).status).toBe(403);
    expect((await authRoute(post('verify', reset))).status).toBe(403);
    expect(client).not.toHaveBeenCalled();
    vi.stubEnv('SUPABASE_URL', 'https://project.supabase.co');
    auth.signInWithOtp.mockResolvedValueOnce({ error: null });
    auth.verifyOtp.mockImplementationOnce(sessionFor(admin));
    auth.updateUser.mockResolvedValueOnce({ data: { user: admin }, error: null });
    expect((await authRoute(post('code', recovery))).status).toBe(200);
    expect((await authRoute(post('verify', reset))).status).toBe(200);
    expect(auth.updateUser).toHaveBeenCalledWith({ password });
  });

  it('never derives a role from request parameters, user metadata, or unverified addresses', async () => {
    const request = new Request(me.url + '?email=demo-admin@example.gov&role=team_admin', {
      headers: { 'x-user-email': 'demo-admin@example.gov', 'x-user-role': 'team_admin' },
    });
    const metadata = { email: admin.email, role: 'team_admin' };
    auth.getUser.mockResolvedValue({
      data: { user: { ...user, user_metadata: metadata, app_metadata: metadata } },
      error: null,
    });
    expect(await (await authRoute(request)).json()).toEqual({ ...normal, displayName: 'Worker', initials: 'W' });
    auth.getUser.mockResolvedValue({
      data: { user: { ...user, email: 'admin@example.gov' } },
      error: null,
    });
    expect(await (await authRoute(request)).json()).toEqual({ ...normal, displayName: 'Admin', initials: 'A' });
    for (const candidate of [
      null,
      { ...admin, email_confirmed_at: null },
      { ...admin, is_anonymous: true },
    ]) {
      auth.getUser.mockResolvedValue({ data: { user: candidate }, error: null });
      expect(await (await authRoute(request)).json()).toEqual({ ...normal, authenticated: false });
    }
  });
});

describe('password sign-in and cookie lifetime', () => {
  const credentials = { email, password, remember: false };
  const persistent = {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: false,
    maxAge: 30 * 24 * 60 * 60,
  };

  it('preserves password whitespace and defaults to a browser session when unchecked', async () => {
    jar.getAll.mockReturnValue([remembered]);
    auth.signInWithPassword.mockImplementationOnce(sessionFor());
    const response = await authRoute(
      post('password', { ...credentials, email: '  Worker@Team.Example.GOV  ' }),
    );
    expect(await response.json()).toEqual({ ok: true });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email, password });
    expectSessionCookie();
    expect(jar.set).toHaveBeenCalledWith(
      remembered.name,
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it('only persists the session if selected and retains the preference across refreshes', async () => {
    auth.signInWithPassword.mockImplementationOnce(sessionFor());
    expect((await authRoute(post('password', { ...credentials, remember: true }))).status).toBe(
      200,
    );
    expect(jar.set).toHaveBeenCalledWith('usagoals-auth', 'signed-in', persistent);
    expect(jar.set).toHaveBeenCalledWith(remembered.name, '1', persistent);

    jar.set.mockClear();
    jar.getAll.mockReturnValue([remembered]);
    auth.getUser.mockImplementationOnce(async () => {
      await setSession('');
      await setSession('refreshed', 'usagoals-auth.0');
      return { data: { user }, error: null };
    });
    expect(await requireUser(me)).toBeNull();
    expect(jar.set).toHaveBeenCalledWith(
      'usagoals-auth',
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
    expect(jar.set).toHaveBeenCalledWith('usagoals-auth.0', 'refreshed', persistent);
    expect(jar.set).toHaveBeenCalledWith(remembered.name, '1', persistent);

    auth.signOut.mockImplementationOnce(async () => {
      await setSession('', 'usagoals-auth.0');
      return { error: null };
    });
    expect((await authRoute(post('logout'))).status).toBe(200);
    expect(jar.set).toHaveBeenCalledWith(
      'usagoals-auth.0',
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
    expect(jar.set).toHaveBeenCalledWith(
      remembered.name,
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it('keeps refreshed session-only cookies transient', async () => {
    auth.getUser.mockImplementationOnce(async () => {
      await setSession();
      return { data: { user }, error: null };
    });
    expect(await requireUser(me)).toBeNull();
    expectSessionCookie();
    expect(jar.set).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed credentials and any role override', async () => {
    for (const body of [
      { email, password },
      { ...credentials, remember: 'yes' },
      { ...credentials, password: '' },
      { ...credentials, role: 'team_admin' },
    ]) {
      expect((await authRoute(post('password', body))).status).toBe(400);
    }
    expect(client).not.toHaveBeenCalled();
  });

  it('exposes no credentials or provider details for a failed sign-in', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ error: { status: 400, message: password } });
    const response = await authRoute(post('password', credentials));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'The email or password is incorrect.' });
    expect(jar.set).not.toHaveBeenCalled();
  });

  it('refuses a session for an unconfirmed or different address', async () => {
    for (const candidate of [admin, { ...user, email_confirmed_at: '' }]) {
      auth.signInWithPassword.mockImplementationOnce(sessionFor(candidate));
      expect((await authRoute(post('password', credentials))).status).toBe(403);
    }
    expect(auth.signOut).toHaveBeenCalledTimes(2);
    expect(jar.set).not.toHaveBeenCalled();
  });
});

describe('email-verified signup and recovery', () => {
  it('passes create:false without admitting whether a recovery account exists', async () => {
    const recovery = { email, create: false };
    expect((await authRoute(post('code', { email, create: 'false' }))).status).toBe(400);
    expect(client).not.toHaveBeenCalled();
    for (const error of [
      null,
      { status: 422, code: 'otp_disabled' },
      { status: 400, code: 'user_not_found' },
    ]) {
      auth.signInWithOtp.mockImplementationOnce(async () => {
        await setSession('verifier', 'usagoals-auth-code-verifier');
        return { error };
      });
      expect(await (await authRoute(post('code', recovery))).json()).toEqual({ ok: true });
      expect(jar.set).not.toHaveBeenCalled();
      expect(auth.signInWithOtp).toHaveBeenCalledWith({
        email,
        options: { shouldCreateUser: false },
      });
    }
    auth.signInWithOtp.mockResolvedValueOnce({ error: { status: 429 } });
    expect((await authRoute(post('code', recovery))).status).toBe(429);
  });

  it('enforces password length before consuming a code', async () => {
    for (const invalid of [
      null,
      12345678,
      '1234567',
      'x'.repeat(73),
      '🌐'.repeat(19),
      '🌐'.repeat(7),
    ]) {
      expect((await authRoute(post('verify', { email, token, password: invalid }))).status).toBe(
        422,
      );
    }
    expect(client).not.toHaveBeenCalled();
  });

  it('sets a password only after verifying the address, then publishes a session cookie', async () => {
    auth.verifyOtp.mockImplementationOnce(sessionFor());
    auth.updateUser.mockImplementationOnce(async () => {
      expect(jar.set).not.toHaveBeenCalled();
      return { data: { user }, error: null };
    });
    const response = await authRoute(post('verify', { email, token, password }));
    expect(await response.json()).toEqual({ ok: true });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: 'email', email, token });
    expect(auth.updateUser).toHaveBeenCalledWith({ password });
    expectSessionCookie();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('preserves passwordless verification and clears any previous remember preference', async () => {
    jar.getAll.mockReturnValue([remembered]);
    auth.verifyOtp.mockImplementationOnce(sessionFor());
    expect((await authRoute(post('verify', { email, token }))).status).toBe(200);
    expect(auth.updateUser).not.toHaveBeenCalled();
    expectSessionCookie();
    expect(jar.set).toHaveBeenCalledWith(
      remembered.name,
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it('does not change passwords for invalid codes or mismatched accounts', async () => {
    auth.verifyOtp.mockResolvedValueOnce({ error: { status: 403 } });
    expect((await authRoute(post('verify', { email, token, password }))).status).toBe(400);
    auth.verifyOtp.mockImplementationOnce(sessionFor(admin));
    expect((await authRoute(post('verify', { email, token, password }))).status).toBe(403);
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(jar.set).not.toHaveBeenCalled();
  });

  it('revokes the new session without issuing cookies on password policy errors or outages', async () => {
    auth.updateUser
      .mockResolvedValueOnce({ error: { status: 400, code: 'weak_password', message: password } })
      .mockResolvedValueOnce({ error: { status: 422, code: 'same_password' } })
      .mockRejectedValueOnce(new Error('offline'));
    for (const status of [422, 422, 503]) {
      auth.verifyOtp.mockImplementationOnce(sessionFor());
      const response = await authRoute(post('verify', { email, token, password }));
      expect(response.status).toBe(status);
      expect(await response.text()).not.toContain(password);
    }
    expect(auth.signOut).toHaveBeenCalledTimes(3);
    expect(jar.set).not.toHaveBeenCalled();
  });
});

describe('government email access', () => {
  it.each([
    'a@example.org',
    'a@notgov',
    'a@x.gov.fake',
    'a@@x.gov',
    'a@.gov',
    'a@a..gov',
    'a@-agency.gov',
  ])('rejects %s before sending or accepting codes', async (bad) => {
    for (const route of ['code', 'verify', 'password']) {
      expect((await authRoute(post(route, { email: bad, token: '123456' }))).status).toBe(403);
    }
    expect(client).not.toHaveBeenCalled();
  });
  it('requires same-origin POSTs and JSON, including logout origin validation', async () => {
    for (const route of ['code', 'verify', 'password', 'demo', 'logout']) {
      expect((await authRoute(post(route, { email }, 'https://example.org'))).status).toBe(403);
      expect((await authRoute(post(route, {}, ''))).status).toBe(403);
      expect((await authRoute(new Request(origin + '/api/auth/' + route))).status).toBe(405);
    }
    const plain = post('code', { email });
    plain.headers.set('content-type', 'text/plain');
    expect((await authRoute(plain)).status).toBe(415);
    expect(client).not.toHaveBeenCalled();
  });
  it('normalizes the email and permits the browser’s exact localhost origin', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    const req = post('code', { email: '  Worker@Team.Example.GOV  ' }, 'http://localhost:3000');
    req.headers.set('host', 'localhost:3000');
    expect((await authRoute(req)).status).toBe(200);
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email, options: { shouldCreateUser: true } });
    expect(client).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.objectContaining({
        cookieOptions: expect.objectContaining({ httpOnly: true, sameSite: 'lax' }),
      }),
    );
  });
  it('rejects malformed codes and denies any unverified session', async () => {
    expect((await authRoute(post('verify', { email, token: 'abc' }))).status).toBe(400);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    auth.verifyOtp.mockResolvedValue({ data: { session: {}, user: { email } }, error: null });
    expect((await authRoute(post('verify', { email, token: '123456' }))).status).toBe(403);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    auth.verifyOtp.mockResolvedValue({ data: { session: {}, user }, error: null });
    const ok = await authRoute(post('verify', { email, token: '123456' }));
    expect(await ok.json()).toEqual({ ok: true });
    expect(ok.headers.get('cache-control')).toContain('no-store');
  });
  it('never sends provider error details to the browser', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { status: 429, message: 'provider details' } });
    const result = await authRoute(post('code', { email }));
    expect(result.status).toBe(429);
    expect(result.headers.get('retry-after')).toBe('60');
    expect(await result.text()).not.toContain('provider details');
  });
  it('checks verified .gov email from Auth for every protected request', async () => {
    for (const candidate of [
      null,
      { email },
      { ...user, is_anonymous: true },
      { ...user, email: 'worker@example.org' },
    ]) {
      auth.getUser.mockResolvedValue({ data: { user: candidate }, error: null });
      expect((await requireUser(me))?.status).toBe(401);
      expect(await (await authRoute(me)).json()).toEqual({
        authenticated: false,
        authentication_enabled: true,
      });
    }
    auth.getUser.mockResolvedValue({ data: { user }, error: null });
    expect(await requireUser(me)).toBeNull();
    expect(await (await authRoute(me)).json()).toEqual({
      authenticated: true,
      authentication_enabled: true,
      displayName: 'Worker',
      initials: 'W',
    });
    auth.signOut.mockResolvedValue({ error: null });
    expect((await authRoute(post('logout'))).status).toBe(200);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
  it('fails closed on absent config or Auth outages', async () => {
    auth.getUser.mockRejectedValue(new Error('offline'));
    expect((await requireUser(me))?.status).toBe(503);
    vi.stubEnv('SUPABASE_URL', '');
    expect((await requireUser(me))?.status).toBe(503);
    expect((await authRoute(me)).status).toBe(503);
  });
});
