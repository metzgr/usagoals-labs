import { createHash } from 'node:crypto';

// Public list responses from a single Apex release, with all pages concatenated.
type Row = Record<string, unknown>;
export type SearchData = {
  documents: Row[];
  goals: Row[];
  objectives: Row[];
  measures: Row[];
  elements: Row[];
  agencies: Row[];
};

const nodeTypes = ['plan', 'goal', 'objective', 'measure', 'plan_element'] as const;
const groupKinds = ['plan', 'goal', 'objective', 'measure', 'question'] as const;
const terms = ['strategic_goal', 'agency_priority_goal', 'cross_agency_priority_goal'] as const;
type NodeType = (typeof nodeTypes)[number];
type GroupKind = (typeof groupKinds)[number];
type Term = (typeof terms)[number];
const entityTypes = {
  plan: 'document',
  goal: 'goal',
  objective: 'objective',
  measure: 'measure',
  question: 'plan_element',
} as const;

type RecordWithId = Row & { id: number };
type Agency = RecordWithId & {
  name: string;
  abbreviation: string | null;
  agency_code: string | null;
  is_cfo_act_agency: boolean;
};
type Plan = RecordWithId & {
  title: string;
  standardized_title: string | null;
  agency_id: number;
  fiscal_year: string | null;
  fiscal_period_start: string | null;
  fiscal_period_end: string | null;
};
type Source = RecordWithId & {
  title: string;
  number: string | null;
  description: string | null;
  source_page: number | null;
  description_source_page: number | null;
  document_id: number;
};
type Goal = Source & {
  parent_goal_id: number | null;
  parent_objective_id: number | null;
  parent_plan_element_id: number | null;
  measures: RecordWithId[];
};
type Objective = Source & { goal_id: number };
type Element = Source & {
  element_type: string;
  text_value: string | null;
  agency_label: string | null;
  objective_id: number;
  goal_id: number;
};
type Measure = Source & {
  name: string;
  agency_label: string | null;
  goal_id: number;
  objective_id: number;
  strategic_plan_element_id: number;
};

type Context = {
  plan: Plan;
  agency?: Agency;
  goal?: Goal;
  objective?: Objective;
  element?: Element;
};
type Node = Context & { type: NodeType; row: RecordWithId };
type Scope = { agencyId?: number; documentId?: number; term?: Term };

function index<T extends RecordWithId>(rows: T[]) {
  return new Map(rows.map((row) => [row.id, row]));
}
function isRoot(goal: Goal) {
  return (
    goal.parent_goal_id == null &&
    goal.parent_objective_id == null &&
    goal.parent_plan_element_id == null
  );
}

function matchesTerm(term: Term | undefined, agency?: Agency, goal?: Goal) {
  if (!term) return true;
  if (!goal || goal.goal_kind !== term) return false;
  return term !== 'strategic_goal' || (isRoot(goal) && !!agency?.is_cfo_act_agency);
}

// List endpoints filter the product sources already. Restrict documents here
// because those endpoints also include performance reports and other material.
function searchNodes(data: SearchData, scope: Scope, browse: boolean) {
  const { agencyId, documentId, term } = scope;
  const agencies = index(data.agencies as Agency[]);
  const goals = index(data.goals as Goal[]);
  const objectives = index(data.objectives as Objective[]);
  const elements = index(data.elements as Element[]);
  const plans = new Map<number, Context>();
  for (const plan of data.documents as Plan[]) {
    if (plan.document_type !== 'strategic_plan') continue;
    if (agencyId !== undefined && agencyId !== plan.agency_id) continue;
    if (documentId !== undefined && documentId !== plan.id) continue;
    plans.set(plan.id, { plan, agency: agencies.get(plan.agency_id) });
  }

  const nodes: Node[] = [];
  const eligiblePlans = new Set<number>();
  const directMeasures = new Map<number, Goal>();
  for (const goal of goals.values()) {
    for (const measure of goal.measures ?? []) directMeasures.set(measure.id, goal);
    const context = plans.get(goal.document_id);
    if (!context || !matchesTerm(term, context.agency, goal)) continue;
    eligiblePlans.add(goal.document_id);
    if (!browse || isRoot(goal)) nodes.push({ ...context, type: 'goal', row: goal, goal });
  }
  for (const context of plans.values()) {
    if (!term || eligiblePlans.has(context.plan.id))
      nodes.push({ ...context, type: 'plan', row: context.plan });
  }
  for (const objective of objectives.values()) {
    const goal = goals.get(objective.goal_id);
    const context = goal && plans.get(goal.document_id);
    if (context && matchesTerm(term, context.agency, goal)) {
      nodes.push({ ...context, type: 'objective', row: objective, goal, objective });
    }
  }
  for (const element of elements.values()) {
    const context = plans.get(element.document_id);
    if (!context) continue;
    const objective = objectives.get(element.objective_id);
    const goal = goals.get(element.goal_id) ?? (objective && goals.get(objective.goal_id));
    // Browsing includes the whole learning agenda of an eligible plan.
    // A text search instead requires the element's own goal to qualify.
    if (browse) {
      if (element.element_type !== 'learning_agenda_question') continue;
      if (term && !eligiblePlans.has(element.document_id)) continue;
    } else if (!matchesTerm(term, context.agency, goal)) continue;
    nodes.push({ ...context, type: 'plan_element', row: element, element, goal, objective });
  }

  for (const row of data.measures as Measure[]) {
    // /measures fills goal_id from the objective for display. A measure listed
    // on a goal is directly owned by it, even when it has a roll-up objective.
    const direct = directMeasures.get(row.id);
    const ownObjective = objectives.get(row.objective_id);
    const element = elements.get(row.strategic_plan_element_id);
    let goal: Goal | undefined, objective: Objective | undefined;
    if (row.strategic_plan_element_id != null) {
      if (!element || direct) continue;
      const elementObjective = objectives.get(element.objective_id);
      goal =
        goals.get(element.goal_id) ??
        (elementObjective && goals.get(elementObjective.goal_id)) ??
        (ownObjective && goals.get(ownObjective.goal_id));
      objective = ownObjective ?? elementObjective;
    } else if (direct || (row.goal_id != null && row.goal_id !== ownObjective?.goal_id)) {
      goal = direct ?? goals.get(row.goal_id);
    } else if (ownObjective) {
      objective = ownObjective;
      goal = goals.get(objective.goal_id);
    }
    const docId = element?.document_id ?? goal?.document_id;
    const context = docId != null && plans.get(docId);
    if (!context || !matchesTerm(term, context.agency, goal)) continue;
    nodes.push({ ...context, type: 'measure', row, goal, objective, element });
  }
  return nodes;
}

const descriptionFields = ['description_source_text', 'description_source_highlight_text'];
const evidenceFields = ['source_text', 'source_highlight_text'];
const narrative = [
  'title',
  'source_heading',
  'description',
  ...evidenceFields,
  ...descriptionFields,
];
const fields: Record<NodeType, string[]> = {
  plan: ['title', 'original_title', 'standardized_title'],
  goal: narrative,
  objective: narrative,
  measure: ['name', 'agency_label', 'description', 'source_heading', ...evidenceFields],
  plan_element: [
    'title',
    'agency_label',
    'description',
    'text_value',
    'source_heading',
    ...evidenceFields,
    ...descriptionFields,
  ],
};

function clean(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}
function fold(text: string) {
  return text.replace(/[‘’ʼ＇]/g, "'").toLowerCase();
}
function title(plan: Plan) {
  return plan.standardized_title || plan.title;
}
function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function matchingField(node: Node, needle: string) {
  const names = fields[node.type];
  for (let index = 0; index < names.length; index++) {
    const field = names[index];
    const raw = node.row[field];
    if (typeof raw !== 'string' || !raw) continue;
    const value = clean(raw);
    const folded = fold(value);
    const hit = folded.indexOf(needle);
    if (hit < 0) continue;
    // Apex first applies a literal SQL substring filter on the stored fields.
    if (
      !fold(raw).includes(needle) &&
      !names.some((name) => {
        const text = node.row[name];
        return typeof text === 'string' && fold(text).includes(needle);
      })
    )
      continue;
    const tier = index !== 0 ? 3 : folded === needle ? 0 : hit === 0 ? 1 : 2;
    const start = Math.max(0, hit - 100),
      end = hit + needle.length + 170;
    const excerpt =
      (start ? '… ' : '') + value.slice(start, end) + (end < value.length ? ' …' : '');
    return { field, excerpt, tier, index };
  }
}

function href(plan: Plan, type: NodeType, id: number, element?: Element) {
  const path = '/extraction/' + plan.id;
  if (type === 'plan') return path;
  const anchor =
    type === 'measure'
      ? 'indicator'
      : type === 'plan_element'
        ? element?.element_type === 'sub_objective'
          ? 'strategy'
          : 'element'
        : type;
  return path + '#' + anchor + '-' + id;
}

function metadata({ plan, agency }: Context) {
  return {
    document_id: plan.id,
    document_title: title(plan),
    agency_id: agency?.id ?? null,
    agency_name: agency?.name ?? null,
    agency_abbreviation: agency?.abbreviation ?? null,
  };
}
function elementLabel(element: Element) {
  return (
    element.agency_label ||
    element.element_type.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}
function hitFor(node: Node, match: NonNullable<ReturnType<typeof matchingField>>) {
  const { plan, agency, type, row, goal, objective } = node;
  const element = type === 'plan_element' ? node.element : undefined;
  const measure = type === 'measure' ? (row as Measure) : undefined;
  const source = type !== 'plan' ? (row as Source) : undefined;
  const label = element ? elementLabel(element) : (measure?.agency_label ?? null);
  const descriptionPage =
    type !== 'measure' && match.field.startsWith('description')
      ? source?.description_source_page
      : null;
  return {
    type,
    id: row.id,
    title:
      type === 'plan'
        ? title(plan)
        : measure?.name || source?.title || element?.text_value || label,
    name: measure?.name ?? null,
    description: source?.description || element?.text_value || null,
    excerpt: match.excerpt,
    matched_field: match.field,
    source_page: descriptionPage || source?.source_page || source?.description_source_page || null,
    ...metadata(node),
    agency_code: agency?.agency_code ?? null,
    profile_href: href(plan, type, row.id, element),
    goal_id: goal?.id ?? null,
    goal_number: goal?.number ?? null,
    parent_goal: type === 'goal' ? null : (goal?.title ?? null),
    objective_id: objective?.id ?? null,
    objective_number: objective?.number ?? null,
    parent_objective: type === 'objective' ? null : (objective?.title ?? null),
    element_type: element?.element_type ?? null,
    element_label: label,
  };
}
type Hit = ReturnType<typeof hitFor>;
type Result = { node: Node; hit: Hit };

function lexical(nodes: Node[], query: string, type?: NodeType): Result[] {
  const needle = fold(query);
  const ranked = [];
  for (const node of nodes) {
    if (type && type !== node.type) continue;
    const found = matchingField(node, needle);
    if (found) ranked.push({ node, hit: hitFor(node, found), ...found });
  }
  ranked.sort(
    (a, b) =>
      a.tier - b.tier ||
      a.index - b.index ||
      compare(a.hit.document_title.toLowerCase(), b.hit.document_title.toLowerCase()) ||
      (a.hit.source_page ?? 0) - (b.hit.source_page ?? 0) ||
      nodeTypes.indexOf(a.node.type) - nodeTypes.indexOf(b.node.type) ||
      a.hit.id - b.hit.id,
  );
  const seen = new Set<string>();
  return ranked.filter(({ hit }) => {
    const key = JSON.stringify([hit.document_id, hit.matched_field, hit.excerpt]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function planBreakdown(results: Result[]) {
  const plans = new Map<number, ReturnType<typeof metadata> & { excerpt_count: number }>();
  for (const { node } of results) {
    const plan = plans.get(node.plan.id);
    if (plan) plan.excerpt_count++;
    else plans.set(node.plan.id, { ...metadata(node), excerpt_count: 1 });
  }
  return [...plans.values()].sort(
    (a, b) =>
      b.excerpt_count - a.excerpt_count ||
      compare(a.document_title.toLowerCase(), b.document_title.toLowerCase()) ||
      a.document_id - b.document_id,
  );
}

function distinct(values: (number | null)[]) {
  return new Set(values.filter((id) => id != null)).size;
}

function card(node: Context, kind: GroupKind, row: RecordWithId, browse: boolean) {
  const { plan, element } = node;
  const type = kind === 'question' ? 'plan_element' : kind;
  const label =
    kind === 'plan'
      ? title(plan)
      : kind === 'measure'
        ? (row as Measure).name
        : (row as Source).title ||
          (kind === 'question'
            ? element?.text_value || (!browse && element && elementLabel(element))
            : null);
  return {
    kind,
    entity_type: entityTypes[kind],
    id: row.id,
    title: label || 'Untitled ' + kind,
    number:
      kind === 'goal' || kind === 'objective' || (kind === 'question' && browse)
        ? ((row as Source).number ?? null)
        : null,
    ...metadata(node),
    fiscal_year: plan.fiscal_year ?? null,
    fiscal_period_start: plan.fiscal_period_start ?? null,
    fiscal_period_end: plan.fiscal_period_end ?? null,
    profile_href: href(plan, type, row.id, element),
    excerpt_count: 0,
    excerpts: [] as Hit[],
    has_more: false,
  };
}
type Card = ReturnType<typeof card>;
function compareKind(a: Card, b: Card) {
  return groupKinds.indexOf(a.kind) - groupKinds.indexOf(b.kind);
}

function browseCards(nodes: Node[]) {
  return nodes
    .map((node) =>
      card(node, node.type === 'plan_element' ? 'question' : node.type, node.row, true),
    )
    .sort(
      (a, b) =>
        compare(a.document_title.toLowerCase(), b.document_title.toLowerCase()) ||
        compareKind(a, b) ||
        compare((a.number || '').toLowerCase(), (b.number || '').toLowerCase()) ||
        compare(a.title.toLowerCase(), b.title.toLowerCase()) ||
        a.id - b.id,
    );
}

// A hit contributes to its owning structural cards, plus every indicator
// directly owned by the matching goal, objective or plan element.
function grouped(nodes: Node[], results: Result[], excerptLimit: number) {
  const indicators = new Map<string, Node[]>();
  function attach(key: string, node: Node) {
    const list = indicators.get(key) ?? [];
    list.push(node);
    indicators.set(key, list);
  }
  for (const node of nodes) {
    if (node.type !== 'measure') continue;
    if (node.goal) attach('goal:' + node.goal.id, node);
    if (node.objective) attach('objective:' + node.objective.id, node);
    if (node.element) attach('plan_element:' + node.element.id, node);
  }
  const groups = new Map<string, { group: Card; rank: number }>();
  results.forEach(({ node, hit }, rank) => {
    function add(kind: GroupKind, row: RecordWithId) {
      const key = kind + ':' + row.id;
      let entry = groups.get(key);
      if (!entry) {
        entry = { group: card(node, kind, row, false), rank };
        groups.set(key, entry);
      }
      const group = entry.group;
      group.excerpt_count++;
      if (group.excerpt_count <= excerptLimit) group.excerpts.push(hit);
      else group.has_more = true;
    }
    add('plan', node.plan);
    if (node.goal && isRoot(node.goal)) add('goal', node.goal);
    if (node.objective) add('objective', node.objective);
    if (node.type === 'measure') add('measure', node.row);
    if (node.type === 'plan_element' && node.element?.element_type === 'learning_agenda_question')
      add('question', node.row);
    for (const indicator of indicators.get(node.type + ':' + node.row.id) ?? [])
      add('measure', indicator.row);
  });
  return [...groups.values()]
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        b.group.excerpt_count - a.group.excerpt_count ||
        compareKind(a.group, b.group) ||
        compare(a.group.title.toLowerCase(), b.group.title.toLowerCase()) ||
        a.group.id - b.group.id,
    )
    .map(({ group }) => group);
}

function agencyBreakdown(groups: Card[], agencies: Agency[]) {
  const counts = new Map<
    number,
    {
      element_count: number;
      plan_count: number;
      goal_count: number;
      objective_count: number;
      measure_count: number;
      question_count: number;
    }
  >();
  for (const { agency_id: id, kind } of groups) {
    if (id == null) continue;
    const tally = counts.get(id) ?? {
      element_count: 0,
      plan_count: 0,
      goal_count: 0,
      objective_count: 0,
      measure_count: 0,
      question_count: 0,
    };
    tally.element_count++;
    tally[`${kind}_count`]++;
    counts.set(id, tally);
  }
  return agencies
    .flatMap((agency) => {
      const tally = counts.get(agency.id);
      if (!tally) return [];
      return [
        {
          agency_id: agency.id,
          agency_name: agency.name,
          agency_abbreviation: agency.abbreviation ?? null,
          is_cfo_act_agency: !!agency.is_cfo_act_agency,
          ...tally,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.element_count - a.element_count ||
        compare(a.agency_name.toLowerCase(), b.agency_name.toLowerCase()),
    );
}

function scoreLess(a: (string | number)[], b: (string | number)[]) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

// Mirror the Apex deterministic browse rotation. Each document contributes
// at most one candidate per kind, retaining canonical order within a queue.
function balance(groups: Card[], agencies: ReturnType<typeof agencyBreakdown>) {
  const priority = new Set(
    agencies
      .filter((a) => a.is_cfo_act_agency || a.agency_abbreviation?.toLowerCase() === 'eop')
      .map((a) => a.agency_id),
  );
  type Queue = { cards: Card[]; index: number };
  const queues = new Map<number, Map<GroupKind, Queue>>();
  const digest = new Map<Card, string>();
  for (const group of groups) {
    const document = queues.get(group.document_id) ?? new Map<GroupKind, Queue>();
    const queue = document.get(group.kind) ?? { cards: [], index: 0 };
    queue.cards.push(group);
    document.set(group.kind, queue);
    queues.set(group.document_id, document);
    digest.set(
      group,
      createHash('sha256')
        .update(['apex-catalog-balanced-v1', group.kind, group.entity_type, group.id].join(':'))
        .digest('hex'),
    );
  }
  const byDocument = new Map<number, number>();
  const byAgency = new Map<string, number>();
  const ordered: Card[] = [];
  const agencyKey = (card: Card) =>
    card.agency_id == null ? 'doc:' + card.document_id : 'agency:' + card.agency_id;
  while (queues.size) {
    const recent = ordered.slice(-3);
    const skip = new Set(recent.map((card) => card.document_id));
    if ([...queues.keys()].every((id) => skip.has(id))) skip.clear();
    let best: { queue: Queue; score: (string | number)[] } | undefined;
    for (const [id, document] of queues) {
      if (skip.has(id)) continue;
      for (const queue of document.values()) {
        const group = queue.cards[queue.index];
        const key = agencyKey(group);
        const featured =
          !ordered.length &&
          group.kind === 'plan' &&
          group.title.toLowerCase().startsWith('national drug control strategy');
        const pmaChild =
          group.agency_abbreviation?.toLowerCase() === 'eop' &&
          group.kind !== 'plan' &&
          fold(group.document_title).includes("president's management agenda");
        const score = [
          Number(!featured),
          byDocument.get(id) ?? 0,
          Number(
            pmaChild ||
              (priority.size > 0 && (group.agency_id == null || !priority.has(group.agency_id))),
          ),
          recent.filter((card) => agencyKey(card) === key).length,
          byAgency.get(key) ?? 0,
          recent.filter((card) => card.kind === group.kind).length,
          queue.index,
          digest.get(group)!,
          groupKinds.indexOf(group.kind),
          group.entity_type,
          group.id,
        ];
        if (!best || scoreLess(score, best.score)) best = { queue, score };
      }
    }
    const queue = best!.queue;
    const selected = queue.cards[queue.index++];
    const key = agencyKey(selected);
    const id = selected.document_id;
    ordered.push(selected);
    byDocument.set(id, (byDocument.get(id) ?? 0) + 1);
    byAgency.set(key, (byAgency.get(key) ?? 0) + 1);
    const document = queues.get(id)!;
    if (queue.index === queue.cards.length) document.delete(selected.kind);
    if (!document.size) queues.delete(id);
  }
  return ordered;
}

function choice<T extends string>(
  value: string | null,
  allowed: readonly T[],
  name: string,
): T | undefined {
  if (value === null) return undefined;
  if (!allowed.includes(value as T)) throw new RangeError('Invalid ' + name);
  return value as T;
}

function integer(
  value: string | null,
  name: string,
  min = Number.MIN_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER,
) {
  if (value === null) return undefined;
  const parsed = Number(value);
  if (
    !/^[+-]?\d+(?:\.0+)?$/.test(value.trim()) ||
    !Number.isSafeInteger(parsed) ||
    parsed < min ||
    parsed > max
  )
    throw new RangeError('Invalid ' + name);
  return parsed;
}

function boolean(value: string | null) {
  if (value === null || ['false', 'no', 'n', '0', 'f', 'off'].includes(value.toLowerCase()))
    return false;
  if (['true', 'yes', 'y', '1', 't', 'on'].includes(value.toLowerCase())) return true;
  throw new RangeError('Invalid topline_goals_only');
}

export function search(url: URL, data: SearchData): unknown {
  const params = url.searchParams;
  const path = url.pathname.replace(/\/$/, '');
  const catalog = path === '/api/search/catalog';
  const excerpts = path.match(/^\/api\/search\/catalog\/([^/]+)\/([^/]+)\/excerpts$/);
  if (!catalog && !excerpts && path !== '/api/search') throw new RangeError('Invalid search path');
  const query = clean(params.get('q') ?? '');
  const browse = !query && catalog;
  if (!browse && Array.from(query).length < 2)
    throw new RangeError('Search query must contain at least 2 characters');
  const scope: Scope = {
    term: choice(params.get('a11_term'), terms, 'a11_term'),
    agencyId: excerpts ? undefined : integer(params.get('agency_id'), 'agency_id'),
    documentId: excerpts ? undefined : integer(params.get('document_id'), 'document_id'),
  };
  const limit = catalog
    ? (integer(params.get('group_limit'), 'group_limit', 1, 100) ?? 30)
    : (integer(params.get('limit'), 'limit', 1, excerpts ? 50 : 100) ?? (excerpts ? 10 : 50));
  const offsetKey = catalog ? 'group_offset' : 'offset';
  const offset = integer(params.get(offsetKey), offsetKey, 0) ?? 0;
  const nodeType =
    catalog || excerpts ? undefined : choice(params.get('node_type'), nodeTypes, 'node_type');
  const kind = choice(
    excerpts ? excerpts[1] : catalog ? params.get('group_kind') : null,
    groupKinds,
    'group_kind',
  );
  const excerptLimit = catalog
    ? (integer(params.get('excerpt_limit'), 'excerpt_limit', 1, 25) ?? 10)
    : offset + limit;
  const order = catalog && choice(params.get('order'), ['document', 'balanced'], 'order');
  if (catalog && boolean(params.get('topline_goals_only')) && !browse)
    throw new RangeError('topline_goals_only is only supported when browsing without q');

  const nodes = searchNodes(data, scope, browse);
  const matches = browse ? [] : lexical(nodes, query, nodeType);
  const plans = planBreakdown(matches);
  if (!catalog && !excerpts) {
    const hits = matches.map(({ hit }) => hit);
    return {
      query,
      total: hits.length,
      plans,
      counts: {
        agencies: distinct(hits.map((hit) => hit.agency_id)),
        plans: plans.length,
        goals: distinct(hits.map((hit) => hit.goal_id)),
        objectives: distinct(hits.map((hit) => hit.objective_id)),
        measures: hits.filter((hit) => hit.type === 'measure').length,
        excerpts: hits.length,
      },
      results: hits.slice(offset, offset + limit),
    };
  }

  const all = browse ? browseCards(nodes) : grouped(nodes, matches, excerptLimit);
  if (excerpts && kind) {
    const entityType = entityTypes[kind];
    if (params.has('entity_type') && params.get('entity_type') !== entityType)
      throw new RangeError(
        'entity_type must be ' + entityType + ' for a ' + kind + ' catalog group',
      );
    const id = integer(excerpts[2], 'group_id');
    const group = all.find((item) => item.kind === kind && item.id === id);
    if (!group)
      throw Object.assign(new RangeError('Search catalog group not found'), { status: 404 });
    return {
      query,
      group_kind: kind,
      entity_type: entityType,
      group_id: id,
      total: group.excerpt_count,
      results: group.excerpts.slice(offset, offset + limit),
    };
  }

  let groups = kind ? all.filter((item) => item.kind === kind) : all;
  const agencies = agencyBreakdown(groups, data.agencies as Agency[]);
  if (browse && order === 'balanced' && scope.documentId === undefined)
    groups = balance(groups, agencies);
  if (scope.agencyId !== undefined && !kind)
    groups = [
      ...groups.filter((item) => item.kind === 'plan'),
      ...groups.filter((item) => item.kind !== 'plan'),
    ];
  const count = (type: GroupKind) => all.filter((item) => item.kind === type).length;
  return {
    query,
    total_excerpts: matches.length,
    total_groups: groups.length,
    plans,
    agencies,
    counts: {
      agencies: distinct(all.map((group) => group.agency_id)),
      plans: count('plan'),
      goals: count('goal'),
      objectives: count('objective'),
      measures: count('measure'),
      questions: count('question'),
      excerpts: matches.length,
    },
    groups: groups.slice(offset, offset + limit),
  };
}
