import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createLocalAccounts } from './account';
import { createTracker, track } from './analytics';

vi.mock('./catalog', () => ({
  updateById: (id: string) => (id === 'update-a' ? { id } : undefined),
  byId: (id: string) => (id === 'topic-a' ? { id, kind: 'topic' } : undefined),
}));

beforeEach(() => {
  vi.stubGlobal('window', {});
  vi.stubEnv('NODE_ENV', 'development');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('allows only structured metadata and public item IDs', () => {
  const result = { count: 2, query: 'private', email: 'alex@example.org', agencyId: 'agency-a' };
  track('explore_searched', result);
  track('feed_item_impression', { itemId: 'alex@example.org', position: 1 });
  track('feed_item_impression', { itemId: 'update-a', position: 0 });
  track('feed_viewed', { count: -1 });
  track('feed_item_opened', { itemId: 'update-a', position: 1 });
  expect(window.__usaGoalsEvents?.map((event) => event.payload)).toEqual([
    { count: 2 },
    { itemId: 'update-a', position: 1 },
  ]);
});

it('tracks successful actions without sending the identity or follow list', () => {
  const store = createLocalAccounts(() => ({ getItem: () => null, setItem: vi.fn() }));
  store.load();
  store.actions.create('Alex', 'alex@example.org', 'agency-a');
  store.actions.complete(['topic-a']);
  store.actions.toggle('topic-a', 'following');
  store.actions.toggle('unknown', 'feed');
  store.actions.toggle('topic-a', 'explore');
  expect(window.__usaGoalsEvents?.map(({ name, payload }) => [name, payload])).toEqual([
    ['account_created', {}],
    ['onboarding_completed', { count: 1 }],
    ['entity_unfollowed', { location: 'following', kind: 'topic' }],
    ['entity_followed', { location: 'explore', kind: 'topic' }],
  ]);
});

it('uses ephemeral sessions and a bounded inspector', () => {
  for (let index = 0; index < 100; index++) track('feed_viewed', { count: index });
  track('signed_out');
  track('signed_in');
  const events = window.__usaGoalsEvents!;
  expect(events).toHaveLength(100);
  expect(events[0].payload).toEqual({ count: 2 });
  expect(events[98].sessionId).toBe(events[0].sessionId);
  expect(events[99].sessionId).not.toBe(events[98].sessionId);
});

it('does not collect events in production', () => {
  vi.stubEnv('NODE_ENV', 'production');
  track('account_created');
  expect(window.__usaGoalsEvents).toBeUndefined();
});

it('accepts only public item IDs from the active snapshot', () => {
  const log = createTracker((id) =>
    id === 'new'
      ? {
          id,
          title: 'Test',
          summary: '',
          type: 'Report',
          date: '2026-12-01',
          agencyId: 'org',
          entityIds: ['org'],
          source: 'Example',
        }
      : undefined,
  );
  log('feed_item_opened', { itemId: 'update-a', position: 1 });
  log('feed_item_opened', { itemId: 'new', position: 1 });
  expect(window.__usaGoalsEvents?.map((event) => event.payload)).toEqual([
    { itemId: 'new', position: 1 },
  ]);
});
