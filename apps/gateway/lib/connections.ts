import type { Row } from '../db/public';

const columns = [
  'Goal Number',
  'Goal',
  'Objective Number',
  'Objective',
  'Source Type',
  'Source',
  'Source Agency',
  'Connection',
  'Connection Type',
  'Target Type',
  'Target',
  'Rationale',
  'Potential Actions',
  'Confidence',
  'Go to connection',
  'Generation Mode',
  'Provider',
  'Model',
  'Reviewer Provider',
  'Reviewer Model',
  'Reviewer Mode',
  'Published At',
];

function field(value: unknown) {
  const text = String(value ?? '');
  const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}
export function connections(url: URL, body: Row, details: Row[]) {
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
  if (q.length > 200) throw new RangeError();
  const types = url.searchParams
    .getAll('source_type')
    .flatMap((s) => s.split(','))
    .map((s) => s.trim())
    .filter(Boolean);
  const byKey = new Map(details.map((d) => [d.connection_key, d]));
  const list = body.connections.filter((item: Row) => {
    if (!q) return true;
    const { anchor_goal, anchor_objective, source, target, summary, connection_type } = item;
    const detail = byKey.get(item.connection_key);
    return [
      anchor_goal.title,
      anchor_objective.title,
      source.label,
      source.organization_name,
      target.title,
      summary,
      connection_type,
      detail?.analysis,
      detail?.opportunities,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
  if (!url.pathname.endsWith('.csv')) return { ...body, total: list.length, connections: list };
  const rows = [columns.join(',')];
  for (const item of list) {
    if (types.length && !types.includes(item.source_type)) continue;
    const d = byKey.get(item.connection_key);
    const run = body.runs.find(
      (r: Row) => r.id === d?.run_id && r.source_type === item.source_type,
    );
    if (!d || !run) throw new Error('Incomplete connection evidence');
    rows.push(
      [
        item.anchor_goal.number,
        item.anchor_goal.title,
        item.anchor_objective.number,
        item.anchor_objective.title,
        item.source_type,
        item.source.label,
        item.source.organization_name,
        item.summary,
        item.connection_type,
        item.target.type,
        item.target.title,
        d.analysis.join('\n'),
        d.opportunities.join(' | '),
        item.confidence,
        item.target.profile_href,
        run.generation_mode,
        run.provider,
        run.model,
        run.reviewer_provider,
        run.reviewer_model,
        run.reviewer_mode,
        run.published_at?.replace(/Z$/, '+00:00'),
      ]
        .map(field)
        .join(','),
    );
  }
  return new Response(rows.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition':
        'attachment; filename="strategy-connections-' + body.document_id + '.csv"',
    },
  });
}
