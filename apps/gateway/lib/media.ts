import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { localAdminEmail } from './local-demo';

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};
export function isAsset(path: string) {
  return /^\/(assets|icons|fonts|artwork)\//.test(path) || path === '/usa-logo.svg';
}

export async function frontend(request: Request) {
  const path = new URL(request.url).pathname;
  const shell = !isAsset(path);
  const root = resolve('../apex/dist');
  const filename = shell ? 'index.html' : decodeURIComponent(path.slice(1));
  const file = resolve(root, filename);
  const mime = types[extname(file)];
  if (
    !file.startsWith(root + sep) ||
    !mime ||
    (!shell && (filename.includes('..') || file.endsWith('.html')))
  )
    return new Response(null, { status: 404 });
  const bytes = await readFile(/* turbopackIgnore: true */ file).catch(() => null);
  if (!bytes)
    return new Response(shell ? 'Build the Apex frontend before starting Labs.' : null, {
      status: shell ? 503 : 404,
    });
  const demoEmail = path === '/login' && localAdminEmail(request);
  const content = demoEmail
    ? bytes
        .toString()
        .replace('</head>', `<meta name="labs-local-inbox" content="${demoEmail}"></head>`)
    : new Uint8Array(bytes);
  return new Response(content, {
    headers: {
      'Content-Type': mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': shell
        ? 'private, no-store'
        : path.startsWith('/assets/')
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'SAMEORIGIN',
    },
  });
}

export async function pdf(hash: string, request: Request) {
  if (!/^[a-f0-9]{64}$/.test(hash)) return new Response(null, { status: 404 });
  const file = resolve('.catalog/pdf', hash + '.pdf');
  const bytes = await readFile(/* turbopackIgnore: true */ file).catch(() => null);
  if (!bytes) return new Response('Source PDF unavailable', { status: 404 });
  if (createHash('sha256').update(bytes).digest('hex') !== hash)
    return new Response('Source PDF mismatch', { status: 409 });
  const headers = new Headers({
    'Content-Type': 'application/pdf',
    'Accept-Ranges': 'bytes',
    ETag: '"' + hash + '"',
    'Cache-Control': 'private, no-store',
  });
  const range = request.headers.get('range');
  if (request.headers.get('if-none-match') === headers.get('etag'))
    return new Response(null, { status: 304, headers });
  const length = bytes.length;
  let start = 0,
    end = length - 1;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m?.[1]) {
      start = Number(m[1]);
      if (m[2]) end = Math.min(end, Number(m[2]));
    } else if (m?.[2]) start = Math.max(0, length - Number(m[2]));
    else start = length;
    if (start > end)
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + length } });
    headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + length);
  }
  headers.set('Content-Length', String(end - start + 1));
  return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
    status: range ? 206 : 200,
    headers,
  });
}
