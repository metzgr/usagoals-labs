import { sampleEntities, sampleUpdates } from './fixtures';

export type Kind = 'agency' | 'topic' | 'strategy' | 'goal' | 'objective';

export type Entity = {
  id: string;
  kind: Kind;
  title: string;
  short?: string;
  aliases?: string[];
  summary: string;
  parentId?: string;
  topicIds?: string[];
  sourceUrl?: string;
};

export type Update = {
  id: string;
  title: string;
  summary: string;
  date: string;
  type: string;
  agencyId: string;
  entityIds: string[];
  source: string;
  sourceUrl?: string;
};

export type FeedItem = Update & { reasons: Entity[] };

export type CatalogQuery = {
  query?: string;
  kind?: Kind;
  agencyId?: string;
  topicId?: string;
};

export interface CatalogRepository {
  byId(id: string): Entity | undefined;
  updateById(id: string): Update | undefined;
  ancestors(id: string): Entity[];
  search(filters?: CatalogQuery): Entity[];
  suggestPriorities(follows: string[]): Entity[];
}

export interface FeedService {
  feedFor(follows: string[]): FeedItem[];
}

export type CatalogSnapshot = { entities: Entity[]; updates: Update[] };

// Each snapshot owns its indexes. Never replace a process-wide catalog when
// rendering a request, since other requests may be using a different revision.
export function createCatalog({ entities, updates: rawUpdates }: CatalogSnapshot) {
  const updates = [...rawUpdates].sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
  );
  const topics = entities.filter((e) => e.kind === 'topic');
  const agencies = entities
    .filter((e) => e.kind === 'agency')
    .sort((a, b) => a.title.localeCompare(b.title));
  const resolveIds = (ids: string[]) => ids.map(byId).filter((e): e is Entity => !!e);
  const entityIndex = new Map(entities.map((item) => [item.id, item]));
  const updateIndex = new Map(updates.map((item) => [item.id, item]));

  function byId(id: string) {
    return entityIndex.get(id);
  }

  function updateById(id: string) {
    return updateIndex.get(id);
  }

  function ancestors(id: string): Entity[] {
    const result: Entity[] = [];
    const seen = new Set([id]);
    let parentId = byId(id)?.parentId;
    while (parentId && !seen.has(parentId)) {
      const parent = byId(parentId);
      if (!parent) break;
      seen.add(parentId);
      result.push(parent);
      parentId = parent.parentId;
    }
    return result;
  }

  // Only the linked branch contributes feed matches. Following an objective
  // never opts someone into its siblings or all activity on its parent plan.
  function matchIds(ids: string[]) {
    const result = new Set<string>();
    for (const id of ids) {
      const entity = byId(id);
      if (!entity) continue;
      for (const node of [entity, ...ancestors(id)]) {
        result.add(node.id);
        node.topicIds?.forEach((topic) => result.add(topic));
      }
    }
    return result;
  }

  const matches = updates.map((update) => ({
    update,
    ids: matchIds([...update.entityIds, update.agencyId]),
  }));

  function feedFor(follows: string[]): FeedItem[] {
    const selected = new Set(follows);
    if (!selected.size) return [];
    const items: FeedItem[] = [];
    for (const { update, ids } of matches) {
      const reasons: Entity[] = [];
      for (const id of ids) {
        const entity = byId(id);
        if (entity && selected.has(id)) reasons.push(entity);
      }
      if (reasons.length) items.push({ ...update, reasons });
    }
    return items;
  }

  // Explore can surface a plan or agency via a topic on one of its goals.
  // This wider discovery index stays separate from the feed's match rules.
  const facets = new Map<string, Set<string>>();
  for (const entity of entities) {
    const ids = matchIds([entity.id]);
    const filters = [...ids].filter((id) => {
      const kind = byId(id)?.kind;
      return kind === 'agency' || kind === 'topic';
    });
    for (const id of ids) {
      const related = facets.get(id) ?? new Set<string>();
      for (const key of filters) related.add(key);
      facets.set(id, related);
    }
  }

  // Rank against the broader discovery index, so a topic on a goal can
  // suggest its entire strategy without subscribing the user to that plan.
  function suggestPriorities(follows: string[]): Entity[] {
    const selected = new Set(follows);
    const priorities = entities
      .filter((e) => e.kind === 'strategy' || e.kind === 'goal' || e.kind === 'objective')
      .map((entity) => {
        const related = new Set([
          entity.id,
          ...ancestors(entity.id).map((e) => e.id),
          ...(facets.get(entity.id) ?? []),
        ]);
        const score = [...related].filter((id) => selected.has(id)).length;
        return { entity, score };
      })
      .sort((a, b) => b.score - a.score);
    const matches = priorities.filter((p) => p.score > 0);
    const pool = matches.length ? matches : priorities;
    return ['strategy', 'goal', 'objective'].flatMap((kind) =>
      pool
        .filter((p) => p.entity.kind === kind)
        .slice(0, 3)
        .map((p) => p.entity),
    );
  }

  function normalize(text: string) {
    return text
      .toLowerCase()
      .replace(/[.']/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  const wordsById = new Map(
    entities.map((entity) => {
      const labels = [entity, ...ancestors(entity.id)].flatMap((node) => [
        node.title,
        node.short,
        ...(node.aliases ?? []),
      ]);
      return [entity.id, normalize([...labels, entity.summary].join(' ')).split(' ')];
    }),
  );
  const acronyms = new Set([
    'ai',
    ...entities.flatMap((entity) => (entity.short ? [normalize(entity.short)] : [])),
  ]);

  // Show examples of all followable kinds on the first page of Explore.
  function mixKinds(results: Entity[]) {
    const groups = new Map<Kind, Entity[]>();
    for (const entity of results) {
      const group = groups.get(entity.kind) ?? [];
      group.push(entity);
      groups.set(entity.kind, group);
    }
    const mixed: Entity[] = [];
    for (let i = 0; mixed.length < results.length; i++) {
      for (const group of groups.values()) {
        if (group[i]) mixed.push(group[i]);
      }
    }
    return mixed;
  }

  function searchCatalog({ query, kind, agencyId, topicId }: CatalogQuery = {}) {
    if (agencyId && byId(agencyId)?.kind !== 'agency') return [];
    if (topicId && byId(topicId)?.kind !== 'topic') return [];
    const terms = normalize(query ?? '')
      .replace(/^us /, '')
      .split(' ')
      .filter(Boolean);
    const results = entities.filter((entity) => {
      if (kind && entity.kind !== kind) return false;
      const related = facets.get(entity.id);
      if (agencyId && !related?.has(agencyId)) return false;
      if (topicId && (entity.kind === 'topic' ? entity.id !== topicId : !related?.has(topicId))) {
        return false;
      }
      if (!terms.length) return true;
      // Match at word boundaries so "IRS" doesn't match "Affairs" and
      // "VA" doesn't match "innovation". Keep short acronyms exact.
      const words = wordsById.get(entity.id) ?? [];
      return terms.every((term) =>
        acronyms.has(term) ? words.includes(term) : words.some((word) => word.startsWith(term)),
      );
    });
    return kind ? results : mixKinds(results);
  }

  return {
    entities,
    updates,
    topics,
    agencies,
    resolveIds,
    byId,
    updateById,
    ancestors,
    searchCatalog,
    suggestPriorities,
    feedFor,
  };
}

// Default offline catalog and existing standalone query API.
export const fixtureCatalog = createCatalog({ entities: sampleEntities, updates: sampleUpdates });
export const {
  entities,
  updates,
  byId,
  updateById,
  ancestors,
  searchCatalog,
  suggestPriorities,
  feedFor,
} = fixtureCatalog;

export const catalogRepository: CatalogRepository = {
  byId,
  updateById,
  ancestors,
  search: searchCatalog,
  suggestPriorities,
};

export const feedService: FeedService = { feedFor };
