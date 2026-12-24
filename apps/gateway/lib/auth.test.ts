import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authRoute, requireUser } from './auth';

const auth = vi.hoisted(() => ({
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
}));
const client = vi.hoisted(() => vi.fn(() => ({ auth })));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock('@supabase/ssr', () => ({ createServerClient: client }));

const origin = 'http://127.0.0.1:3000';
const email = 'worker@team.example.gov';
const user = { email, email_confirmed_at: '2026-12-01T00:00:00Z' };
const me = new Request(origin + '/api/auth/me');
function post(route: string, body: object = {}, requestOrigin = origin) {
  return new Request(origin + '/api/auth/' + route, {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'public-test');
  vi.stubEnv('GATEWAY_ORIGIN', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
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
    for (const route of ['code', 'verify']) {
      expect((await authRoute(post(route, { email: bad, token: '123456' }))).status).toBe(403);
    }
    expect(client).not.toHaveBeenCalled();
  });
  it('requires same-origin POSTs and JSON, including logout origin validation', async () => {
    for (const route of ['code', 'verify', 'logout']) {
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
