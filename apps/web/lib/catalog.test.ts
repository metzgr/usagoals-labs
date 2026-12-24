import { describe, expect, it } from 'vitest';

import { createLocalAccounts } from './account';
import {
  ancestors,
  byId,
  catalogRepository,
  createCatalog,
  type CatalogSnapshot,
  entities,
  feedFor,
  feedService,
  type Kind,
  searchCatalog,
  updateById,
  updates,
} from './catalog';

const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe('request catalogs', () => {
  it('keeps lookups, search, recommendations, and feeds isolated across snapshots', () => {
    const snapshot = {
      entities: [
        { id: 'org', kind: 'agency', title: 'Agency North', summary: '' },
        { id: 'theme', kind: 'topic', title: 'Navigation', summary: '' },
        {
          id: 'plan',
          kind: 'strategy',
          title: 'Roads',
          summary: '',
          parentId: 'org',
          topicIds: ['theme'],
        },
      ],
      updates: [{ ...updates[0], id: 'report', agencyId: 'org', entityIds: ['plan'] }],
    } satisfies CatalogSnapshot;
    const first = createCatalog(snapshot);
    const second = createCatalog({
      entities: [{ id: 'org', kind: 'agency', title: 'Agency South', summary: '' }],
      updates: [],
    });

    expect(first.agencies[0].title).toBe('Agency North');
    expect(second.byId('org')?.title).toBe('Agency South');
    expect(first.searchCatalog({ query: 'north', topicId: 'theme', kind: 'strategy' })).toEqual([
      first.byId('plan'),
    ]);
    expect(second.searchCatalog({ query: 'north' })).toEqual([]);
    expect(first.suggestPriorities(['theme'])).toEqual([first.byId('plan')]);
    expect(ids(first.feedFor(['theme', 'org']))).toEqual(['report']);
    expect(second.feedFor(['org'])).toEqual([]);
    expect(byId('org')).toBeUndefined();
    expect(first.byId('agency-gsa')).toBeUndefined();
  });

  it('validates local subscriptions against the active catalog only', () => {
    const custom = createCatalog({
      entities: [{ id: 'incoming', kind: 'topic', title: 'New topic', summary: '' }],
      updates: [],
    });
    const store = createLocalAccounts(
      () => ({ getItem: () => null, setItem: () => {} }),
      custom.byId,
    );
    store.load();
    store.actions.create('Casey', 'casey@example.org', null);
    store.actions.complete(['incoming', 'agency-gsa']);
    expect(store.getSnapshot().profile?.follows).toEqual(['incoming']);
    store.actions.toggle('agency-gsa', 'explore');
    store.actions.toggle('incoming', 'explore');
    expect(store.getSnapshot().profile?.follows).toEqual([]);
  });
});

describe('fixture coverage', () => {
  it('has unique keys, valid parents, topic links and feed coverage for every follow', () => {
    const minimums: Record<Kind, number> = {
      agency: 40,
      topic: 12,
      strategy: 15,
      goal: 30,
      objective: 60,
    };
    for (const [kind, minimum] of Object.entries(minimums)) {
      expect(entities.filter((item) => item.kind === kind).length).toBeGreaterThanOrEqual(minimum);
    }
    expect(updates.length).toBeGreaterThanOrEqual(80);
    const keys = [...ids(entities), ...ids(updates)];
    expect(new Set(keys).size).toBe(keys.length);
    const parentKinds = { strategy: 'agency', goal: 'strategy', objective: 'goal' };
    for (const entity of entities) {
      if (entity.kind !== 'agency' && entity.kind !== 'topic') {
        expect(byId(entity.parentId ?? '')?.kind).toBe(parentKinds[entity.kind]);
      }
      for (const id of entity.topicIds ?? []) expect(byId(id)?.kind).toBe('topic');
      expect(feedFor([entity.id]).length, entity.id).toBeGreaterThan(0);
    }
    for (const item of updates) {
      expect(byId(item.agencyId)?.kind).toBe('agency');
      expect(item.entityIds.length).toBeGreaterThan(0);
      for (const id of item.entityIds) expect(byId(id)).toBeDefined();
      expect(item.source).toBeTruthy();
      expect(new Date(item.date).toISOString().slice(0, 10)).toBe(item.date);
    }
    expect(new Set(updates.map((item) => item.type))).toEqual(
      new Set([
        'Announcement',
        'Performance report',
        'Plan publication',
        'Objective update',
        'Cross-agency effort',
      ]),
    );
  });
});

describe('catalog', () => {
  it('shows examples across kinds without dropping or repeating results', () => {
    const results = searchCatalog();
    expect(new Set(results.slice(0, 5).map((item) => item.kind)).size).toBe(5);
    expect(ids(results).sort()).toEqual(ids(entities).sort());
  });

  it('resolves parents nearest first and tolerates missing links', () => {
    expect(ids(ancestors('objective-gsa-forms'))).toEqual([
      'goal-gsa-services',
      'strategy-gsa',
      'agency-gsa',
    ]);
    expect(ancestors('agency-gsa')).toEqual([]);
    expect(ancestors('removed')).toEqual([]);
    expect(byId('unknown')).toBeUndefined();
    expect(updateById('update-forms-pilot')?.agencyId).toBe('agency-gsa');
  });

  it('finds names, aliases, abbreviations and parent context', () => {
    expect(ids(catalogRepository.search({ kind: 'agency', query: '  i.R.s. ' }))).toEqual([
      'agency-treas',
    ]);
    expect(ids(searchCatalog({ kind: 'agency', query: 'VA' }))).toEqual(['agency-va']);
    expect(ids(searchCatalog({ kind: 'agency', query: 'Office personnel' }))).toEqual([
      'agency-opm',
    ]);
    expect(ids(searchCatalog({ kind: 'objective', query: 'gsa forms' }))).toContain(
      'objective-gsa-forms',
    );
    expect(searchCatalog({ query: 'nonexistent' })).toEqual([]);
  });

  it('suggests whole strategies via their goals without widening a topic follow', () => {
    const workforce = catalogRepository.suggestPriorities(['topic-workforce']);
    expect(ids(workforce)).toContain('strategy-opm');
    expect(ids(workforce)).not.toContain('strategy-gsa');
    expect(workforce.every((e) => searchCatalog({ topicId: 'topic-workforce' }).includes(e))).toBe(
      true,
    );
    expect(catalogRepository.suggestPriorities([])).toHaveLength(9);
  });

  it('combines facets across levels without pulling in unrelated siblings', () => {
    const filters = { agencyId: 'agency-gsa', topicId: 'topic-service-delivery' };
    expect(ids(searchCatalog({ ...filters, kind: 'strategy' }))).toEqual(['strategy-gsa']);
    expect(ids(searchCatalog({ ...filters, kind: 'goal' }))).toEqual(['goal-gsa-services']);
    expect(ids(searchCatalog({ ...filters, kind: 'objective' }))).toEqual([
      'objective-gsa-forms',
      'objective-gsa-mobile',
    ]);
    expect(ids(searchCatalog({ ...filters, kind: 'topic' }))).toEqual(['topic-service-delivery']);
    expect(searchCatalog({ ...filters, agencyId: 'agency-epa' })).toEqual([]);
  });
});

describe('personalized feed', () => {
  it('unions all reasons and keeps one item when follows overlap', () => {
    const follows = [
      'agency-gsa',
      'agency-sba',
      'topic-technology',
      'objective-gsa-forms',
      'strategy-gsa',
      'goal-gsa-services',
      'topic-service-delivery',
    ];
    const feed = feedService.feedFor([...follows, 'agency-gsa', 'missing-id']);
    expect(new Set(ids(feed)).size).toBe(feed.length);
    const item = feed.find((entry) => entry.id === 'update-forms-pilot')!;
    expect(ids(item.reasons).sort()).toEqual([...follows].sort());
    expect(feedFor([...follows].reverse())).toEqual(feed);
    const narrowed = feedFor(['agency-sba']).find((entry) => entry.id === item.id)!;
    expect(ids(narrowed.reasons)).toEqual(['agency-sba']);
  });

  it('keeps an objective follow narrow and ignores stale IDs', () => {
    const feed = feedFor(['objective-gsa-forms']);
    expect(ids(feed)).toEqual(['update-forms-pilot', 'update-gsa-forms']);
    expect(feedFor([])).toEqual([]);
    expect(feedFor(['removed'])).toEqual([]);
  });

  it('orders updates by descending date with a stable ID tiebreak', () => {
    const all = feedFor(ids(entities));
    expect(all).toHaveLength(updates.length);
    for (let i = 1; i < all.length; i++) {
      const earlier = all[i - 1],
        current = all[i];
      expect(earlier.date >= current.date).toBe(true);
      if (earlier.date === current.date) expect(earlier.id < current.id).toBe(true);
    }
  });
});
