import { Pool } from 'pg';
import { lakebaseConfig } from '../../web/db/connection';
import type { Row } from '../db/public';
import { connections } from './connections';
import { pdf } from './media';
import { press } from './press';
import { search, type SearchData } from './search';

const state = globalThis as typeof globalThis & { labsReader?: Pool };
function reader() {
  if (!state.labsReader) {
    const db = new Pool({
      ...lakebaseConfig(),
      max: 4,
      idleTimeoutMillis: 60000,
      statement_timeout: 20000,
    });
    db.on('error', () => console.error('Catalog connection interrupted.'));
    state.labsReader = db;
  }
  return state.labsReader;
}

// A compact, release-keyed in-memory search index. Never sent to the browser.
// Keep one warm release, including during concurrent first searches.
let index: { release: string; data: Promise<SearchData> } | undefined;
function searchData(db: Pool, release: string) {
  if (index?.release !== release) {
    const data = db
      .query(
        `
      SELECT kind, (payload - ARRAY['children','plan_elements','objectives','stakeholder_relations','agency_mentions','measurement_instances','summary_citations']) AS item
      FROM apex_catalog.nodes WHERE release=$1 AND kind IN ('documents','goals','objectives','measures','plan-elements','agencies')
      ORDER BY kind,position`,
        [release],
      )
      .then(({ rows }) => {
        const data: SearchData = {
          documents: [],
          goals: [],
          objectives: [],
          measures: [],
          elements: [],
          agencies: [],
        };
        for (const row of rows)
          data[(row.kind === 'plan-elements' ? 'elements' : row.kind) as keyof SearchData].push(
            row.item,
          );
        return data;
      })
      .catch((e) => {
        if (index?.release === release) index = undefined;
        throw e;
      });
    index = { release, data };
  }
  return index.data;
}
function integer(s: string) {
  if (!/^\d+$/.test(s) || Number(s) > 2147483647) throw new RangeError();
  return Number(s);
}
async function list(db: Pool, release: string, kind: string, params: URLSearchParams) {
  const limit = integer(params.get('limit') ?? '200');
  const offset = integer(params.get('offset') ?? '0');
  if (limit > (kind === 'plan-elements' ? 2000 : 1000)) throw new RangeError();
  const values: (number | string)[] = [release, kind, limit, offset];
  const where = ['release=$1', 'kind=$2'];
  for (const key of [
    'agency_id',
    'document_id',
    'goal_id',
    'objective_id',
    'element_type',
    'trend',
    'fiscal_year',
    'tag',
  ]) {
    const v = params.get(key);
    if (!v) continue;
    const p = '$' + values.push(key.endsWith('_id') ? integer(v) : v);
    if (key === 'tag') where.push('position(' + p + " in payload->>'tags')>0");
    else if (key === 'fiscal_year' && kind === 'goals')
      where.push(
        "document_id IN (SELECT id FROM apex_catalog.nodes WHERE release=$1 AND kind='documents' AND payload->>'fiscal_year'=" +
          p +
          ')',
      );
    else if (key === 'document_id' || key === 'agency_id') where.push(key + '=' + p);
    else where.push("payload->>'" + key + "'=" + p);
  }
  const result = await db.query(
    `
    WITH selected AS (SELECT position,payload FROM apex_catalog.nodes WHERE ${where.join(' AND ')})
    SELECT (SELECT count(*)::int FROM selected) AS total,
      ARRAY(SELECT payload FROM selected ORDER BY position LIMIT $3 OFFSET $4) AS data`,
    values,
  );
  return { ...result.rows[0], limit, offset };
}

export async function serveCatalog(request: Request, url: URL) {
  const path = decodeURIComponent(url.pathname.slice(5));
  const db = reader();
  const release: string = (await db.query('SELECT release FROM apex_catalog.live')).rows[0]
    ?.release;
  if (!release) throw new Error('No published catalog');
  const resource = async (key: string): Promise<Row | undefined> =>
    (
      await db.query('SELECT payload FROM apex_catalog.resources WHERE release=$1 AND path=$2', [
        release,
        key,
      ])
    ).rows[0]?.payload;
  if (
    /^(press-releases|plans|win-impact)(\/|$)|^(goals|objectives)\/\d+\/(objective-match-counts|matches)$/.test(
      path,
    )
  )
    return press(url, db, release);
  if (/^search(\/|$)/.test(path)) return search(url, await searchData(db, release));
  const detail = path.match(
    /^(agencies|documents|goals|objectives|measures|plan-elements)(?:\/(\d+))?$/,
  );
  if (detail) {
    const [, kind, raw] = detail;
    if (!raw) return list(db, release, kind, url.searchParams);
    const id = integer(raw);
    if (kind === 'objectives') {
      const { rows } = await db.query(
        `
        SELECT (o.payload - 'measure_count') || detail AS payload
        FROM apex_catalog.nodes o JOIN apex_catalog.nodes g
          ON g.release=o.release AND g.kind='goals' AND g.id=o.parent_id
        CROSS JOIN LATERAL jsonb_array_elements(g.payload->'objectives') AS detail
        WHERE o.release=$1 AND o.kind='objectives' AND o.id=$2 AND (detail->>'id')::int=o.id`,
        [release, id],
      );
      return rows[0]?.payload;
    }
    return (
      await db.query(
        'SELECT payload FROM apex_catalog.nodes WHERE release=$1 AND kind=$2 AND id=$3',
        [release, kind, id],
      )
    ).rows[0]?.payload;
  }
  const source = path.match(/^documents\/(\d+)\/pdf$/);
  if (source) {
    const { rows } = await db.query(
      "SELECT payload->>'source_hash' hash FROM apex_catalog.nodes WHERE release=$1 AND kind='documents' AND id=$2",
      [release, integer(source[1])],
    );
    if (!rows.length) return;
    return pdf(rows[0].hash, request);
  }
  const links = path.match(/^(documents\/\d+\/connections)(\.csv)?$/);
  if (links) {
    const response = await resource(links[1]);
    if (!response) return;
    const keys = response.connections.map((i: Row) => 'connections/' + i.connection_key);
    const details =
      keys.length && (links[2] || url.searchParams.get('q'))
        ? (
            await db.query(
              'SELECT payload FROM apex_catalog.resources WHERE release=$1 AND path=ANY($2::text[])',
              [release, keys],
            )
          ).rows.map((r) => r.payload)
        : [];
    return connections(url, response, details);
  }
  const extraction = path.match(/^extraction\/(\d+)$/);
  if (extraction)
    return (await resource('evaluation/' + extraction[1] + '/review'))?.llm_goals.sort(
      (a: Row, b: Row) => a.id - b.id,
    );
  if (
    /^(openapi\.json|themes|connections\/[\w:-]+|evaluation\/\d+\/review|agencies\/\d+\/profile|(?:report-measures|extraction-status)\/\d+)$/.test(
      path,
    )
  )
    return resource(path);
  if (path.startsWith('themes/')) return resource('themes/' + encodeURIComponent(path.slice(7)));
  return undefined;
}
