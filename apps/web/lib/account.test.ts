import { describe, expect, it, vi } from 'vitest';

import { accountKey, createLocalAccounts } from './account';

vi.mock('./catalog', () => ({
  byId: (id: string) => (id === 'topic-a' ? { id, kind: 'topic' } : undefined),
}));

function memory(raw: string | null = null) {
  return {
    getItem: () => raw,
    setItem: (key: string, value: string) => {
      expect(key).toBe(accountKey);
      raw = value;
    },
  };
}

describe('demo profiles', () => {
  it('restores the current account and keeps its interests separate from its agency', () => {
    const storage = memory();
    const first = createLocalAccounts(() => storage);
    expect(first.getSnapshot().ready).toBe(false);
    first.load();
    expect(first.getSnapshot()).toMatchObject({ ready: true, profiles: [], profile: null });
    first.actions.create('Alex', ' Alex@example.org ', 'agency-a');
    first.actions.complete(['topic-a', 'topic-a', 'unknown']);
    first.actions.update('Alex F', 'agency-b');

    const second = createLocalAccounts(() => storage);
    second.load();
    expect(second.getSnapshot().profile).toEqual({
      id: first.getSnapshot().profile?.id,
      name: 'Alex F',
      email: 'alex@example.org',
      agencyId: 'agency-b',
      onboarded: true,
      follows: ['topic-a'],
    });
    second.actions.toggle('topic-a', 'following');
    second.actions.toggle('unknown', 'detail');
    expect(second.getSnapshot().profile?.follows).toEqual([]);
    second.actions.toggle('topic-a', 'explore');
    expect(second.getSnapshot().profile?.follows).toEqual(['topic-a']);
  });

  it('isolates users, handles skips and deletes only the active profile', () => {
    const storage = memory();
    const { load, actions, getSnapshot } = createLocalAccounts(() => storage);
    load();
    actions.create('Alex', 'alex@example.org', null);
    actions.complete(['topic-a']);
    const [alex] = getSnapshot().profiles;
    actions.signOut();
    actions.signIn('unknown');
    actions.toggle('topic-a', 'feed');
    expect(getSnapshot().profile).toBeNull();
    actions.create('Duplicate', 'ALEX@example.org', null);
    expect(getSnapshot().profiles).toHaveLength(1);
    actions.create('Sam', 'sam@example.org', null);
    expect(getSnapshot().profile?.onboarded).toBe(false);
    actions.complete([], true);
    expect(getSnapshot().profile).toMatchObject({ onboarded: true, follows: [] });
    actions.remove();
    load();
    expect(getSnapshot().profiles).toEqual([alex]);
    expect(getSnapshot().profile).toBeNull();
    actions.signIn(alex.id);
    expect(getSnapshot().profile?.follows).toEqual(['topic-a']);
  });

  it.each(['{broken', '{"version":2}'])(
    'preserves unreadable storage while using memory',
    (raw) => {
      const storage = memory(raw);
      const store = createLocalAccounts(() => storage);
      store.load();
      store.actions.create('Alex', 'alex@example.org', null);
      store.load();
      expect(store.getSnapshot()).toMatchObject({ storageError: true, profile: { name: 'Alex' } });
      expect(storage.getItem()).toBe(raw);
    },
  );

  it('still saves in memory when the storage quota is exhausted', () => {
    const storage = {
      ...memory(),
      setItem: () => {
        throw new Error('quota');
      },
    };
    const store = createLocalAccounts(() => storage);
    store.load();
    store.actions.create('Alex', 'alex@example.org', null);
    store.actions.complete(['topic-a']);
    expect(store.getSnapshot()).toMatchObject({
      storageError: true,
      profile: { follows: ['topic-a'] },
    });
  });
});
