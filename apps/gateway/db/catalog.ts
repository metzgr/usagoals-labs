import { readFile } from 'node:fs/promises';
import { digest, pdfPath, read, origin, type Row } from './public';

export interface Node {
  kind: string;
  id: number;
  source_key: string;
  document_id: number | null;
  agency_id: number | null;
  parent_kind: string | null;
  parent_id: number | null;
  position: number;
  payload: Row;
}
type Parent = [string, number] | undefined;

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// Strip operational metadata at every depth, including embedded records.
export function published(value: unknown) {
  return JSON.parse(
    JSON.stringify(value, (key, v) => {
      if (
        /^(ingestion_notes|ingestion_method|ingested_at|airtable_id|screenshot_path|drift_details|full_extraction_details|qa_findings|reviewer_outputs|adjudication|raw_response|prompt|file_path)$/.test(
          key,
        )
      )
        return key === 'file_path' && v ? 'published' : undefined;
      return v;
    }),
  );
}
export function validateTree(nodes: Node[]) {
  const tree = new Map(nodes.map((n) => [n.kind + '/' + n.id, n]));
  assert(tree.size === nodes.length, 'Duplicate source IDs');
  const verified = new Set<Node>();
  for (const node of nodes) {
    let n = node;
    const path = new Set<Node>();
    while (!verified.has(n)) {
      assert(!path.has(n), 'Cyclic hierarchy at ' + n.kind + '/' + n.id);
      path.add(n);
      if (!n.parent_kind) break;
      const p = tree.get(n.parent_kind + '/' + n.parent_id);
      assert(p, 'Missing parent for ' + n.kind + '/' + n.id);
      if (n.document_id && p.document_id)
        assert(n.document_id === p.document_id, 'Cross-document link');
      n = p;
    }
    path.forEach((v) => verified.add(v));
  }
}

export async function stage() {
  const nodes: Node[] = [];
  const resources = new Map<string, unknown>();
  const articles: Row[] = [],
    matches: Row[] = [];
  const counts: Record<string, number> = {};
  async function keep(path: string) {
    const value = published(await read(path));
    resources.set(path, value);
    return value;
  }
  const docs = published(await read('documents')) as Row[];
  const byDoc = new Map(docs.map((d) => [d.id, d]));
  const direct = new Map<number, number>();
  const pdfMissing: number[] = [];
  const planHashes = new Set<string>();
  const reviewedGoals = new Map<number, number>();
  function add(kind: string, payload: Row, parent?: Parent, key?: string) {
    assert(Number.isSafeInteger(payload.id) && payload.id > 0, 'Invalid ' + kind + ' ID');
    const doc = kind === 'documents' ? payload : byDoc.get(payload.document_id);
    if (payload.document_id) assert(doc, 'Unknown document');
    const lineage = doc?.source_hash ?? 'global';
    if (doc && kind !== 'documents')
      assert(
        doc.full_extraction_status === 'accepted' && doc.full_extraction_completed_at,
        'Unaccepted document has extracted rows',
      );
    const position = counts[kind] ?? 0;
    counts[kind] = position + 1;
    nodes.push({
      kind,
      id: payload.id,
      source_key: kind + '/' + (key ?? lineage + '/' + payload.id),
      parent_kind: parent?.[0] ?? null,
      parent_id: parent?.[1] ?? null,
      document_id: doc?.id ?? null,
      agency_id: payload.agency_id ?? doc?.agency_id ?? null,
      position,
      payload,
    });
  }
  for (const a of await read<Row[]>('agencies')) {
    add('agencies', a, a.parent_agency_id ? ['agencies', a.parent_agency_id] : undefined);
    const profile = await keep('agencies/' + a.id + '/profile');
    // Share the document registry's PDF availability with every profile.
    profile.documents = profile.documents.map((doc: Row) => {
      const registered = byDoc.get(doc.id);
      assert(registered && registered.source_hash === doc.source_hash, 'Stale agency document');
      return registered;
    });
    profile.goal_count = profile.goals.filter(
      (g: Row) => !g.parent_goal_id && !g.parent_objective_id && !g.parent_plan_element_id,
    ).length;
  }
  for (const doc of docs) {
    const id = doc.id;
    const hash = doc.source_hash;
    assert(/^[a-f0-9]{64}$/.test(hash) && !planHashes.has(hash), 'Invalid document hash');
    planHashes.add(hash);
    const pdf = await readFile(pdfPath(hash)).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
    });
    if (pdf)
      assert(digest(pdf) === hash && pdf.subarray(0, 5).toString() === '%PDF-', 'Bad PDF ' + id);
    else {
      // A catalogued edition with a missing official file remains browsable.
      assert(doc.full_extraction_status !== 'accepted', 'Missing accepted plan PDF ' + id);
      pdfMissing.push(id);
      doc.pdf_url = null;
      doc.file_path = null;
    }
    add('documents', doc, ['agencies', doc.agency_id]);
    const review = await keep('evaluation/' + id + '/review');
    assert(
      review.document.id === id &&
        review.document.full_extraction_run_id === doc.full_extraction_run_id,
      'Review has changed ' + id,
    );
    review.document = { ...review.document, ...doc };
    for (const goal of review.llm_goals) {
      assert(goal.document_id === id && !reviewedGoals.has(goal.id), 'Broken review hierarchy');
      reviewedGoals.set(goal.id, id);
    }
    await keep('extraction-status/' + id);
    await keep('report-measures/' + id);
    const connections = await keep('documents/' + id + '/connections');
    for (const item of connections.connections) await keep('connections/' + item.connection_key);
  }
  for (const g of published(await read('goals'))) {
    assert(reviewedGoals.get(g.id) === g.document_id, 'Missing plan review goal');
    add(
      'goals',
      g,
      g.parent_goal_id
        ? ['goals', g.parent_goal_id]
        : g.parent_objective_id
          ? ['objectives', g.parent_objective_id]
          : g.parent_plan_element_id
            ? ['plan-elements', g.parent_plan_element_id]
            : ['documents', g.document_id],
    );
    for (const m of g.measures) direct.set(m.id, g.id);
  }
  for (const o of published(await read('objectives'))) add('objectives', o, ['goals', o.goal_id]);
  for (const e of published(await read('plan-elements')))
    add(
      'plan-elements',
      e,
      e.parent_element_id
        ? ['plan-elements', e.parent_element_id]
        : e.objective_id
          ? ['objectives', e.objective_id]
          : e.goal_id
            ? ['goals', e.goal_id]
            : ['documents', e.document_id],
    );
  for (const m of published(await read('measures'))) {
    const goal = direct.get(m.id);
    add(
      'measures',
      m,
      goal
        ? ['goals', goal]
        : m.strategic_plan_element_id
          ? ['plan-elements', m.strategic_plan_element_id]
          : m.objective_id
            ? ['objectives', m.objective_id]
            : undefined,
    );
  }
  const themes = await keep('themes');
  for (const [i, t] of themes.entries()) {
    add('themes', { id: i + 1, ...t }, undefined, t.theme);
    await keep('themes/' + encodeURIComponent(t.theme));
  }
  for (const p of await keep('plans')) {
    add('priorities', p, undefined, p.slug);
    for (const g of p.goals) {
      add('pma-goals', g, ['priorities', p.id]);
      for (const o of g.objectives) add('pma-objectives', o, ['pma-goals', g.id]);
    }
  }
  validateTree(nodes);
  assert(counts.goals === reviewedGoals.size, 'Unmatched review goals');
  const summary = await keep('plans/summary');
  const wins = await keep('press-releases/wins');
  const impacts: Row[] = await keep('win-impact?limit=1000');
  const winIds = new Set(wins.wins.map((r: Row) => r.id));
  assert(
    winIds.size === wins.wins.length &&
      impacts.length === winIds.size &&
      impacts.every((r) => winIds.has(r.id)),
    'Incomplete win-impact coverage',
  );
  await keep('openapi.json');
  const refs = new Map(
    nodes
      .filter((n) => n.kind === 'objectives' || n.kind === 'pma-objectives')
      .map((n) => [n.id, n.parent_id]),
  );
  const elements = new Set(nodes.filter((n) => n.kind === 'plan-elements').map((n) => n.id));
  for (const item of await read<Row[]>('press-releases')) {
    const { matches: links, ...article } = published(await read('press-releases/' + item.id));
    assert(
      article.id === item.id && article.url === item.url && links.length === item.attempt_count,
      'Mismatched press detail',
    );
    articles.push(article);
    for (const [position, m] of links.entries()) {
      assert(refs.get(m.objective_id) === m.goal_id, 'Unresolved publication link');
      if (m.strategic_plan_element_id !== null)
        assert(elements.has(m.strategic_plan_element_id), 'Missing match evidence');
      assert(winIds.has(m.id) === (m.status === 'match'), 'Win mismatch');
      matches.push({ id: m.id, article_id: article.id, position, payload: m });
    }
  }
  const extra: Row[] = await readFile('.catalog/publishers.json', 'utf8')
    .then((v) => JSON.parse(v))
    .catch((e) => {
      if (e.code === 'ENOENT') return [];
      throw e;
    });
  const ids = new Set(articles.map((a) => a.id)),
    urls = new Set(articles.map((a) => a.url));
  let additional = 0;
  for (const a of extra) {
    if (ids.has(a.id) || urls.has(a.url)) continue;
    const { id, source, title, url, published_at, body_text, verified_url, sha256 } = a;
    for (const link of [url, verified_url]) {
      const u = new URL(link);
      assert(
        u.protocol === 'https:' && /[.](gov|mil)$/.test(u.hostname) && !u.username && !u.password,
        'Unexpected publisher',
      );
    }
    assert(
      verified_url === url &&
        digest(body_text) === sha256 &&
        Number.isSafeInteger(id) &&
        id > 0 &&
        title &&
        published_at &&
        source,
      'Unverified source',
    );
    articles.push({
      id,
      source,
      title,
      url,
      published_at,
      body_text,
      verified_url,
      sha256,
      match_count: 0,
      nonmatch_count: 0,
      attempt_count: 0,
      scraped_at: null,
      last_seen_at: null,
    });
    ids.add(id);
    urls.add(url);
    additional++;
  }
  assert(
    summary.goal_count === counts.goals + counts['pma-goals'] &&
      summary.objective_count === counts.objectives + counts['pma-objectives'],
    'Incomplete strategy inventory',
  );
  assert(
    summary.match_count === wins.wins.length &&
      wins.wins.length === matches.filter((m) => m.payload.status === 'match').length,
    'Inconsistent wins',
  );
  const records = Array.from(resources, ([path, payload]) => ({ path, payload }));
  const manifest = {
    source: origin,
    counts,
    accepted: docs.filter((d) => d.full_extraction_status === 'accepted').length,
    pdfs: docs.length - pdfMissing.length,
    pdfMissing,
    articles: articles.length,
    additional,
    matches: matches.length,
    resources: records.length,
  };
  const release = digest(JSON.stringify([manifest, nodes, articles, matches, records]));
  return { release, manifest, nodes, articles, matches, records };
}
