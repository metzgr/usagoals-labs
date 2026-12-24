import 'server-only';

const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

// The demo account and team label are fixtures for this local stack.
// Next may normalize request.url, so also check the browser and proxy hosts.
export function localAdminEmail(request: Request) {
  if (process.env.SUPABASE_URL !== 'http://127.0.0.1:54321') return;
  if (!loopbackHost.test(new URL(request.url).host)) return;
  for (const header of ['host', 'x-forwarded-host']) {
    const host = request.headers.get(header);
    if (host !== null && !loopbackHost.test(host)) return;
  }
  const origin = process.env.GATEWAY_ORIGIN;
  if (origin && !loopbackHost.test(origin.match(/^https?:\/\/([^/]+)\/?$/i)?.[1] ?? '')) return;
  return 'demo-admin@example.gov';
}
