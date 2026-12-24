import { readFile } from 'node:fs/promises';
import type { Client } from 'pg';
import { assert, type stage } from './catalog';

type Data = Awaited<ReturnType<typeof stage>>;

async function verify(db: Client, release: string) {
  const row = (
    await db.query(
      `
    SELECT r.manifest,
     (SELECT jsonb_object_agg(kind,n) FROM (SELECT kind,count(*) n FROM nodes WHERE release=r.id GROUP BY kind) k) counts,
     (SELECT count(*)::int FROM resources WHERE release=r.id) resources,
     (SELECT count(*)::int FROM articles WHERE release=r.id) articles,
     (SELECT count(*)::int FROM matches WHERE release=r.id) matches,
     (SELECT count(*)::int FROM topic_links WHERE release=r.id) topics
    FROM releases r WHERE id=$1`,
      [release],
    )
  ).rows[0];
  assert(row?.counts && row.topics > 0, 'Release absent or missing topics');
  for (const [kind, n] of Object.entries(row.manifest.counts))
    assert(row.counts[kind] === n, 'Invalid count for ' + kind);
  for (const key of ['resources', 'articles', 'matches'])
    assert(row[key] === row.manifest[key], 'Invalid ' + key);
  return row.manifest;
}

async function publish(db: Client, data: Data) {
  const { release, manifest } = data;
  const current = (
    await db.query('SELECT manifest FROM live JOIN releases ON releases.id=live.release')
  ).rows[0]?.manifest;
  if (current) {
    for (const [kind, n] of Object.entries(current.counts as Record<string, number>))
      assert(manifest.counts[kind] >= n, 'Inventory loss for ' + kind);
    for (const k of ['pdfs', 'accepted', 'articles', 'matches'] as const)
      assert(manifest[k] >= current[k], 'Inventory loss for ' + k);
  }
  const inserted = await db.query(
    'INSERT INTO releases(id,manifest) VALUES ($1,$2) ON CONFLICT DO NOTHING',
    [release, manifest],
  );
  if (!inserted.rowCount) return;
  async function bulk(rows: unknown[], sql: string) {
    for (let i = 0; i < rows.length; i += 250)
      await db.query(sql, [release, JSON.stringify(rows.slice(i, i + 250))]);
  }
  await db.query(
    'INSERT INTO targets(source_key) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING',
    [data.nodes.map((n) => n.source_key)],
  );
  await bulk(
    data.nodes,
    `
    INSERT INTO nodes(release,kind,id,target_id,parent_kind,parent_id,document_id,agency_id,position,payload)
    SELECT $1,r.kind,r.id,t.id,r.parent_kind,r.parent_id,r.document_id,r.agency_id,r.position,r.payload
    FROM jsonb_to_recordset($2::jsonb) r(kind text,id int,source_key text,parent_kind text,parent_id int,document_id int,agency_id int,position int,payload jsonb)
    JOIN targets t USING(source_key)`,
  );
  await db.query(
    `
    INSERT INTO topic_links
    SELECT $1,t.target_id,g.target_id FROM nodes g
    JOIN nodes t ON t.release=g.release AND t.kind='themes'
    AND t.payload->>'theme'=ANY(regexp_split_to_array(lower(g.payload->>'tags'),'[ ,]+'))
    WHERE g.kind='goals' AND g.release=$1`,
    [release],
  );
  await bulk(
    data.records,
    `INSERT INTO resources SELECT $1,r.path,r.payload FROM jsonb_to_recordset($2::jsonb) r(path text,payload jsonb)`,
  );
  await bulk(
    data.articles,
    `INSERT INTO articles SELECT $1,(v->>'id')::int,v->>'source',(v->>'published_at')::timestamptz,v->>'title',v->>'url',v FROM jsonb_array_elements($2::jsonb) v`,
  );
  await bulk(
    data.matches,
    `INSERT INTO matches SELECT $1,r.id,r.article_id,(payload->>'goal_id')::int,(payload->>'objective_id')::int,payload->>'status',r.position,r.payload FROM jsonb_to_recordset($2::jsonb) r(id int,article_id int,position int,payload jsonb)`,
  );
  await db.query('SET CONSTRAINTS ALL IMMEDIATE');
}
export async function activate(db: Client, task: string, data: Data | null) {
  assert(
    ['publish', 'verify', 'rollback'].includes(task) && !!data === (task === 'publish'),
    'Unexpected release operation',
  );
  try {
    await db.query('BEGIN');
    await db.query("SET LOCAL lock_timeout = '5s'");
    if (task !== 'verify')
      await db.query("SELECT pg_advisory_xact_lock(hashtext('apex_catalog.publish'))");
    const exists = (await db.query("SELECT to_regnamespace('apex_catalog') AS ns")).rows[0].ns;
    if (!exists && data) await db.query(await readFile('db/schema.sql', 'utf8'));
    await db.query('SET LOCAL search_path TO apex_catalog, pg_catalog');
    const live = (await db.query('SELECT * FROM live')).rows[0];
    if (data) await publish(db, data);
    const release = data?.release ?? (task === 'rollback' ? live?.previous : live?.release);
    assert(release, 'No matching publication');
    const manifest = await verify(db, release);
    if (task !== 'verify' && release !== live?.release)
      await db.query(
        'INSERT INTO live(release) VALUES ($1) ON CONFLICT(singleton) DO UPDATE SET previous=live.release, release=excluded.release',
        [release],
      );
    await db.query('COMMIT');
    return { release, manifest, changed: release !== live?.release };
  } catch (e) {
    await db.query('ROLLBACK').catch(() => {});
    throw e;
  }
}
