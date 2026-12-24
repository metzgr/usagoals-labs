import { authRoute, requireUser } from '@/lib/auth';
import { frontend, isAsset } from '@/lib/media';
import { serveCatalog } from '@/lib/serve';

export const dynamic = 'force-dynamic';
async function handle(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname;
  try {
    if (path.startsWith('/api/auth/')) return authRoute(request);
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, { status: 405 });
    if (path === '/login' || isAsset(path)) return await frontend(request);
    const denied = await requireUser(request);
    if (path.startsWith('/api/')) {
      if (denied) return denied;
      const data = await serveCatalog(request, url);
      const result =
        data instanceof Response
          ? data
          : data === undefined
            ? Response.json({ detail: 'Not found' }, { status: 404 })
            : Response.json(data);
      result.headers.set('Cache-Control', 'private, no-store');
      return result;
    }
    if (denied) {
      const dest = path + url.search;
      return new Response(null, {
        status: 303,
        headers: {
          Location: dest === '/' ? '/login' : '/login?next=' + encodeURIComponent(dest),
          'Cache-Control': 'no-store',
        },
      });
    }
    return await frontend(request);
  } catch (error) {
    if (error instanceof RangeError || error instanceof URIError)
      return Response.json(
        { detail: 'Invalid request' },
        { status: 'status' in error && error.status === 404 ? 404 : 422 },
      );
    const code = error instanceof Error && 'code' in error ? error.code : 'unknown';
    console.error('Catalog request failed', code);
    return Response.json(
      { detail: 'The catalog is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
export { handle as GET, handle as POST, handle as HEAD };
