import type { Pool } from 'pg';

type Counts = {
  source: string;
  total: number;
  attempt_count: number;
  match_count: number;
  nonmatch_count: number;
  goal_count: number;
  objective_count: number;
};
type Summary = { agencies: { source_key: string }[] };
type Objective = { id: number; match_count: number };
type Plan = { goals: { objectives: Objective[]; match_count: number }[]; match_count: number };
type Impact = {
  id: number;
  press_release_id: number;
  goal_id: number;
  objective_id: number;
  geographies: { id: number }[];
  populations: { id: number }[];
};

function integer(raw: string | null) {
  if (raw == null) return null;
  if (!/^-?\d+$/.test(raw) || Math.abs(Number(raw)) > 2147483647)
    throw new RangeError('Invalid integer');
  return Number(raw);
}

function pagination(params: URLSearchParams) {
  const limit = integer(params.get('limit')) ?? 200;
  const offset = integer(params.get('offset')) ?? 0;
  if (limit < 0 || limit > 1000 || offset < 0) throw new RangeError('Invalid pagination');
  return { limit, offset };
}

function boolean(raw: string | null) {
  if (raw == null || /^(false|f|0|no|n|off)$/i.test(raw)) return false;
  if (/^(true|t|1|yes|y|on)$/i.test(raw)) return true;
  throw new RangeError('Invalid boolean');
}

async function resource<T>(pool: Pool, release: string, path: string) {
  const { rows } = await pool.query<{ payload: T }>(
    'SELECT payload FROM apex_catalog.resources WHERE release=$1 AND path=$2',
    [release, path],
  );
  return rows[0]?.payload;
}

async function publishers(pool: Pool, release: string) {
  const { rows } = await pool.query<Counts>(
    `
    SELECT a.source, count(distinct a.id)::int AS total, count(m.id)::int AS attempt_count,
      count(m.id) FILTER (WHERE lower(m.status)='match')::int AS match_count,
      count(m.id) FILTER (WHERE lower(m.status)<>'match')::int AS nonmatch_count,
      count(distinct m.goal_id) FILTER (WHERE lower(m.status)='match')::int AS goal_count,
      count(distinct m.objective_id) FILTER (WHERE lower(m.status)='match')::int AS objective_count
    FROM apex_catalog.articles a
    LEFT JOIN apex_catalog.matches m ON m.release=a.release AND m.article_id=a.id
    WHERE a.release=$1 AND a.source<>''
    GROUP BY a.source ORDER BY lower(a.source)`,
    [release],
  );
  return rows;
}

async function summary(pool: Pool, release: string) {
  const [original, counts] = await Promise.all([
    resource<Summary>(pool, release, 'plans/summary'),
    publishers(pool, release),
  ]);
  if (!original) return undefined;
  // Retain the Apex directory even for agencies with no imported releases.
  const index = new Map(counts.map((c) => [c.source.toLowerCase(), c]));
  const sources = new Set([...original.agencies.map((a) => a.source_key), ...index.keys()]);
  const agencies = [...sources].sort().map((source_key, i) => {
    const entry = index.get(source_key);
    const name = source_key.toUpperCase();
    return {
      id: i + 1,
      name,
      abbreviation: name,
      agency_code: null,
      source_key,
      goal_count: entry?.goal_count ?? 0,
      objective_count: entry?.objective_count ?? 0,
      match_count: entry?.match_count ?? 0,
    };
  });
  return {
    ...original,
    agencies,
    agency_count: agencies.length,
    match_count: agencies.reduce((sum, a) => sum + a.match_count, 0),
  };
}

async function matchCounts(
  pool: Pool,
  release: string,
  agency: string | null,
  goal: number | null,
) {
  const { rows } = await pool.query<{ objective_id: number; count: number }>(
    `
    SELECT m.objective_id, count(*)::int AS count
    FROM apex_catalog.matches m
    JOIN apex_catalog.articles a ON m.release=a.release AND a.id=m.article_id
    WHERE m.release=$1 AND lower(m.status)='match'
      AND ($2::text IS NULL OR lower(a.source)=$2)
      AND ($3::int IS NULL OR m.goal_id=$3)
    GROUP BY m.objective_id`,
    [release, agency, goal],
  );
  return new Map(rows.map((row) => [row.objective_id, row.count]));
}

async function plans(pool: Pool, release: string, agency: string | null) {
  const all = await resource<Plan[]>(pool, release, 'plans');
  if (!agency || !all) return all;
  const counts = await matchCounts(pool, release, agency, null);
  const sum = (items: { match_count: number }[]) =>
    items.reduce((n, item) => n + item.match_count, 0);
  return all.map((plan) => {
    const goals = plan.goals.map((goal) => {
      const objectives = goal.objectives.map((o) => ({ ...o, match_count: counts.get(o.id) ?? 0 }));
      return { ...goal, objectives, match_count: sum(objectives) };
    });
    return { ...plan, goals, match_count: sum(goals) };
  });
}

async function objectiveMatches(
  pool: Pool,
  release: string,
  objective: number,
  agency: string | null,
  all: boolean,
) {
  const { rows } = await pool.query<{ status: string }>(
    `
    SELECT a.id AS press_release_id,a.url,a.title,a.source,a.payload->'published_at' AS published_at,
      m.status,m.payload->'confidence' AS confidence,m.payload->'alignment_status' AS alignment_status,
      m.payload->'rationale' AS rationale,m.payload->'evidence_snippets' AS evidence_snippets,
      m.payload->'model' AS model,m.payload->'matched_at' AS matched_at
    FROM apex_catalog.matches m
    JOIN apex_catalog.articles a ON m.release=a.release AND a.id=m.article_id
    WHERE m.release=$1 AND m.objective_id=$2 AND ($3::text IS NULL OR lower(a.source)=$3)
      AND ($4::boolean OR lower(m.status)='match')
    ORDER BY m.id`,
    [release, objective, agency, all],
  );
  if (!rows.length) {
    const exists = await pool.query(
      `SELECT 1 FROM apex_catalog.nodes
      WHERE release=$1 AND kind IN ('objectives','pma-objectives') AND id=$2`,
      [release, objective],
    );
    if (!exists.rows.length) return undefined;
  }
  return { objective_id: objective, total: rows.length, ...tally(rows), results: rows };
}

function tally(items: { status: string }[]) {
  const match_count = items.filter((m) => m.status.toLowerCase() === 'match').length;
  return { match_count, nonmatch_count: items.length - match_count };
}

async function impact(pool: Pool, release: string, p: URLSearchParams) {
  const { limit, offset } = pagination(p);
  const agency = integer(p.get('agency_id'));
  const goal = integer(p.get('goal_id'));
  const objective = integer(p.get('objective_id'));
  const article = integer(p.get('press_release_id'));
  const population = integer(p.get('population_id'));
  const geography = integer(p.get('geography_id'));
  const goals =
    agency === null
      ? null
      : new Set(
          (
            await pool.query<{ id: number }>(
              `
    SELECT id FROM apex_catalog.nodes
    WHERE release=$1 AND kind IN ('goals','pma-goals') AND agency_id=$2`,
              [release, agency],
            )
          ).rows.map((row) => row.id),
        );
  const all = await resource<Impact[]>(pool, release, 'win-impact?limit=1000');
  return all
    ?.filter(
      (row) =>
        (!goals || goals.has(row.goal_id)) &&
        (goal === null || row.goal_id === goal) &&
        (objective === null || row.objective_id === objective) &&
        (article === null || row.press_release_id === article) &&
        (population === null || row.populations.some((t) => t.id === population)) &&
        (geography === null || row.geographies.some((t) => t.id === geography)),
    )
    .slice(offset, offset + limit);
}

async function wins(
  pool: Pool,
  release: string,
  source: string | null,
  goal: number | null,
  objective: number | null,
) {
  const all = await resource<{ wins: { id: number }[]; no_match_release_count: number }>(
    pool,
    release,
    'press-releases/wins',
  );
  if (!all || (source === null && goal === null && objective === null)) return all;
  const { rows } = await pool.query<{ id: number; article_id: number; win: boolean }>(
    `
    SELECT m.id,m.article_id,lower(m.status)='match' AS win
    FROM apex_catalog.matches m
    JOIN apex_catalog.articles a ON m.release=a.release AND a.id=m.article_id
    WHERE m.release=$1 AND ($2::text IS NULL OR lower(a.source)=$2)
      AND ($3::int IS NULL OR m.goal_id=$3) AND ($4::int IS NULL OR m.objective_id=$4)`,
    [release, source, goal, objective],
  );
  const matched = new Set(rows.filter((r) => r.win).map((r) => r.id));
  const attempts = new Set(rows.map((r) => r.article_id));
  for (const row of rows) if (row.win) attempts.delete(row.article_id);
  return { wins: all.wins.filter((w) => matched.has(w.id)), no_match_release_count: attempts.size };
}

async function articles(
  pool: Pool,
  release: string,
  source: string | null,
  goal: number | null,
  objective: number | null,
  p: URLSearchParams,
) {
  const { limit, offset } = pagination(p);
  // Filter attempts before counting. A publisher with no verdicts still has
  // articles in the unfiltered list but contributes no goal or objective hits.
  const { rows } = await pool.query(
    `
    WITH counts AS (
      SELECT article_id, count(*)::int AS attempts, count(*) FILTER (WHERE lower(status)='match')::int AS wins
      FROM apex_catalog.matches
      WHERE release=$1 AND ($3::int IS NULL OR goal_id=$3) AND ($4::int IS NULL OR objective_id=$4)
      GROUP BY article_id
    ), hits AS (
      SELECT a.id, a.published_at, coalesce(c.attempts,0) AS attempts, coalesce(c.wins,0) AS wins
      FROM apex_catalog.articles a LEFT JOIN counts c ON c.article_id=a.id
      WHERE a.release=$1 AND ($2::text IS NULL OR lower(a.source)=$2)
        AND (($3 IS NULL AND $4 IS NULL) OR c.article_id IS NOT NULL)
    ), page AS (
      SELECT * FROM hits ORDER BY published_at DESC,id DESC LIMIT $5 OFFSET $6
    )
    SELECT (SELECT count(*)::int FROM hits) AS total,
      coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'url',a.url,'source',a.source,
        'published_at',a.payload->'published_at','scraped_at',a.payload->'scraped_at',
        'last_seen_at',a.payload->'last_seen_at','attempt_count',p.attempts,'match_count',p.wins,
        'nonmatch_count',p.attempts-p.wins) ORDER BY p.published_at DESC,p.id DESC),'[]'::jsonb) AS data
    FROM page p JOIN apex_catalog.articles a ON a.release=$1 AND a.id=p.id`,
    [release, source, goal, objective, limit, offset],
  );
  return { ...rows[0], limit, offset };
}

export async function press(url: URL, pool: Pool, release: string): Promise<unknown> {
  const path = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
  const p = url.searchParams;
  const agency = p.get('agency_source')?.trim().toLowerCase() || null;
  if (path === 'plans/summary') return summary(pool, release);
  if (path === 'plans') return plans(pool, release, agency);
  if (path === 'win-impact') return impact(pool, release, p);
  if (path === 'press-releases/sources') {
    return (await publishers(pool, release)).map(
      ({ source, total, attempt_count, match_count, nonmatch_count }) => ({
        source,
        total,
        attempt_count,
        match_count,
        nonmatch_count,
      }),
    );
  }

  const goalRoute = path.match(/^goals\/(\d+)\/objective-match-counts$/);
  if (goalRoute) {
    const goal = integer(goalRoute[1])!;
    const { rows } = await pool.query<{ objectives: { id: number }[] }>(
      `
      SELECT payload->'objectives' AS objectives FROM apex_catalog.nodes
      WHERE release=$1 AND kind IN ('goals','pma-goals') AND id=$2`,
      [release, goal],
    );
    if (!rows.length) return undefined;
    const counts = await matchCounts(pool, release, agency, goal);
    const objectives = rows[0].objectives.map((o) => ({
      objective_id: o.id,
      match_count: counts.get(o.id) ?? 0,
    }));
    return {
      goal_id: goal,
      total_match_count: objectives.reduce((sum, o) => sum + o.match_count, 0),
      objectives,
    };
  }
  const objectiveRoute = path.match(/^objectives\/(\d+)\/matches$/);
  if (objectiveRoute)
    return objectiveMatches(
      pool,
      release,
      integer(objectiveRoute[1])!,
      agency,
      boolean(p.get('include_nonmatches')),
    );

  if (!/^press-releases(?:\/(?:wins|\d+))?$/.test(path)) return undefined;
  const raw = p.get('source')?.trim().toLowerCase() || null;
  const source = raw === 'usdt' ? 'treas' : raw;
  // In the press routes an objective overrides a simultaneous goal filter.
  const objective = integer(p.get('objective_id'));
  const goalParam = integer(p.get('goal_id'));
  const goal = objective === null ? goalParam : null;
  if (path === 'press-releases') return articles(pool, release, source, goal, objective, p);
  if (path === 'press-releases/wins') return wins(pool, release, source, goal, objective);
  const id = integer(path.split('/')[1]);
  const { rows } = await pool.query<{ payload: object; matches: { status: string }[] }>(
    `
    SELECT a.payload,coalesce((SELECT jsonb_agg(m.payload ORDER BY m.position)
      FROM apex_catalog.matches m WHERE m.release=a.release AND m.article_id=a.id
        AND ($3::int IS NULL OR m.goal_id=$3) AND ($4::int IS NULL OR m.objective_id=$4)
    ),'[]'::jsonb) AS matches FROM apex_catalog.articles a WHERE a.release=$1 AND a.id=$2`,
    [release, id, goal, objective],
  );
  if (!rows.length) return undefined;
  const { payload, matches } = rows[0];
  return { ...payload, matches, attempt_count: matches.length, ...tally(matches) };
}
