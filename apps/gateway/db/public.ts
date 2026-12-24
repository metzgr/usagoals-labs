import { fallback } from './pdf-fallback';
import { createHash } from 'node:crypto';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

// The acquisition process is deliberately independent from the CF CLI. No ambient
// cookies, service bindings, authentication headers or government credentials.
export const origin = 'https://apex.app.cloud.gov/api/';
export const cache = resolve('.catalog', 'public');
export const pdfPath = (hash: string) => resolve('.catalog', 'pdf', hash + '.pdf');
export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
// Wire records vary by endpoint. Validate entity keys and linkage during staging.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export const name = (path: string) => resolve(cache, encodeURIComponent(path) + '.json');

async function store(path: string, data: string | Buffer) {
  const tmp = path + '.' + process.pid;
  await writeFile(tmp, data, { mode: 0o600 });
  await rename(tmp, path);
}

async function acquire(path: string, pdf = false) {
  const url = new URL(path, origin);
  if (!url.href.startsWith(origin)) throw new Error('Refusing non-public Apex endpoint');
  for (let i = 0; ; i++) {
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(90000) });
      if (!response.ok) throw new Error(path + ' returned ' + response.status);
      if (pdf) return Buffer.from(await response.arrayBuffer());
      if (!response.headers.get('content-type')?.includes('application/json'))
        throw new Error('Expected JSON');
      return await response.json();
    } catch (err) {
      if (i >= 3 || /returned 4[0-9]{2}$/.test((err as Error).message)) throw err;
      await pause(1000 * 2 ** i);
    }
  }
}
export async function read<T = Row>(path: string): Promise<T> {
  return JSON.parse(await readFile(name(path), 'utf8'));
}
export async function get<T = Row>(path: string): Promise<T> {
  try {
    return await read<T>(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  const data = await acquire(path);
  await store(name(path), JSON.stringify(data));
  return data;
}
async function list(path: string) {
  const rows: Row[] = [];
  let total;
  do {
    const result = await get(path + '?limit=1000&offset=' + rows.length);
    if (
      (total !== undefined && total !== result.total) ||
      !Array.isArray(result.data) ||
      result.offset !== rows.length ||
      (result.total && !result.data.length)
    )
      throw new Error('Unstable pagination for ' + path);
    total = result.total;
    rows.push(...result.data);
  } while (rows.length < total);
  if (rows.length !== total || new Set(rows.map((x) => x.id)).size !== total)
    throw new Error('Truncated or duplicate ' + path);
  await store(name(path), JSON.stringify(rows));
  console.log(path, rows.length);
}
async function pdf(doc: Row) {
  if (!/^[a-f0-9]{64}$/.test(doc.source_hash)) throw new Error('Invalid hash for ' + doc.id);
  const file = pdfPath(doc.source_hash);
  if (
    await readFile(file).then(
      (buf) => digest(buf) === doc.source_hash,
      () => false,
    )
  )
    return;
  const data = await acquire('documents/' + doc.id + '/pdf', true).catch(async (error) => {
    if (!/returned 404$/.test(error.message)) throw error;
    return await fallback(doc.source_hash);
  });
  if (!data) {
    console.warn('Unavailable public PDF', doc.id);
    return;
  }
  if (
    !Buffer.isBuffer(data) ||
    digest(data) !== doc.source_hash ||
    data.subarray(0, 5).toString() !== '%PDF-'
  )
    throw new Error('PDF mismatch ' + doc.id);
  await store(file, data);
}
export async function workers<T>(items: T[], fn: (item: T) => Promise<unknown>, concurrency = 3) {
  let next = 0;
  const failures: string[] = [];
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < items.length) {
        const index = next++;
        try {
          await fn(items[index]);
        } catch (e) {
          failures.push((e as Error).message);
          console.warn(failures.at(-1));
        }
        if (items.length > 100 && (index + 1) % 100 === 0)
          console.log(index + 1, 'of', items.length);
      }
    }),
  );
  if (failures.length)
    throw new Error('Failed ' + failures.length + ' public reads. Rerun to resume.');
}
export async function download() {
  await mkdir(cache, { recursive: true });
  await mkdir('.catalog/pdf', { recursive: true });
  await workers(
    ['documents', 'agencies', 'goals', 'objectives', 'measures', 'plan-elements', 'press-releases'],
    list,
  );
  const docs = await read<Row[]>('documents');
  const paths = [
    'openapi.json',
    'themes',
    'plans',
    'plans/summary',
    'press-releases/sources',
    'press-releases/wins',
    'win-impact?limit=1000',
  ];
  for (const doc of docs) {
    paths.push('documents/' + doc.id + '/connections', 'evaluation/' + doc.id + '/review');
  }
  for (const agency of await read<Row[]>('agencies'))
    paths.push('agencies/' + agency.id + '/profile');
  await workers(paths, get);
  const press = await read<Row[]>('press-releases');
  await supplement();
  await workers([...docs, ...press], (row) =>
    row.source_hash ? pdf(row) : get('press-releases/' + row.id),
  );
}

export async function supplement() {
  const impactPath = 'win-impact?limit=1000';
  const first = await get<Row[]>(impactPath);
  if (first.length === 1000) {
    const all = [...first];
    while (all.length % 1000 === 0) {
      const page = await get<Row[]>(impactPath + '&offset=' + all.length);
      if (!page.length) break;
      const seen = new Set(all.map((r) => r.id));
      if (page.some((r) => seen.has(r.id))) throw new Error('Repeated impact page');
      all.push(...page);
    }
    await store(name(impactPath), JSON.stringify(all));
  }
  const paths = (await read<Row[]>('themes')).map((t) => 'themes/' + encodeURIComponent(t.theme));
  for (const d of await read<Row[]>('documents')) {
    paths.push('report-measures/' + d.id, 'extraction-status/' + d.id);
    for (const item of (await read('documents/' + d.id + '/connections')).connections) {
      paths.push('connections/' + item.connection_key);
    }
  }
  await workers([...new Set(paths)], get);
}
