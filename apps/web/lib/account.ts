import { z } from 'zod';

import { track } from './analytics';
import { byId as fixtureById } from './catalog';

export const accountKey = 'usagoals:accounts:v1';

const profileSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string(),
  agencyId: z.string().nullable(),
  onboarded: z.boolean(),
  follows: z.array(z.string()),
});

const accountsSchema = z.object({
  version: z.literal(1),
  activeId: z.string().nullable(),
  profiles: z.array(profileSchema),
});

export type Profile = z.infer<typeof profileSchema>;
type Accounts = z.infer<typeof accountsSchema>;
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
type FollowLocation = 'feed' | 'explore' | 'following' | 'detail';

export interface AuthService {
  create(name: string, email: string, agencyId: string | null): void;
  signIn(id: string): void;
  signOut(): void;
  remove(): void;
}

export interface ProfileRepository {
  update(name: string, agencyId: string | null): void;
  complete(follows: string[], skipped?: boolean): void;
}

export interface SubscriptionRepository {
  toggle(id: string, location: FollowLocation): void;
}

function snapshot(accounts: Accounts, ready: boolean, storageError: boolean) {
  const { profiles, activeId } = accounts;
  const profile = profiles.find((item) => item.id === activeId) ?? null;
  return { ready, profiles, profile, storageError };
}

const empty: Accounts = { version: 1, activeId: null, profiles: [] };
const initial = snapshot(empty, false, false);

// One store per mounted app. Browser storage is accessed only after hydration.
// A demo profile is a local preference set, never an authentication credential.
export function createLocalAccounts(
  storage: () => StoragePort = () => window.localStorage,
  byId: typeof fixtureById = fixtureById,
) {
  let state = initial;
  const listeners = new Set<() => void>();

  function publish(accounts: Accounts, storageError: boolean) {
    state = snapshot(accounts, true, storageError);
    listeners.forEach((notify) => notify());
  }

  function load() {
    if (state.storageError) return;
    try {
      const raw = storage().getItem(accountKey);
      publish(raw === null ? empty : accountsSchema.parse(JSON.parse(raw)), false);
    } catch {
      // Preserve unreadable data. This session can continue in memory.
      publish(empty, true);
    }
  }

  function save(profiles: Profile[], activeId: string | null) {
    const accounts: Accounts = { version: 1, profiles, activeId };
    if (!state.storageError) {
      try {
        storage().setItem(accountKey, JSON.stringify(accounts));
      } catch {
        publish(accounts, true);
        return;
      }
    }
    publish(accounts, state.storageError);
  }

  function replace(profile: Profile) {
    save(
      state.profiles.map((item) => (item.id === profile.id ? profile : item)),
      profile.id,
    );
  }

  const actions: AuthService & ProfileRepository & SubscriptionRepository = {
    create(name: string, email: string, agencyId: string | null) {
      const address = email.trim().toLowerCase();
      if (state.profiles.some((item) => item.email === address)) return;
      const profile: Profile = {
        // randomUUID is unavailable on plain HTTP when previewing on a local network.
        id: crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-'),
        name: name.trim(),
        email: address,
        agencyId,
        onboarded: false,
        follows: [],
      };
      save([...state.profiles, profile], profile.id);
      track('account_created');
    },
    signIn(id: string) {
      if (!state.profiles.some((item) => item.id === id)) return;
      save(state.profiles, id);
      track('signed_in');
    },
    signOut() {
      if (!state.profile) return;
      save(state.profiles, null);
      track('signed_out');
    },
    update(name: string, agencyId: string | null) {
      if (!state.profile) return;
      replace({ ...state.profile, name: name.trim(), agencyId });
      track('account_updated');
    },
    complete(follows: string[], skipped = false) {
      if (!state.profile) return;
      const valid = [...new Set(follows)].filter((id) => byId(id));
      replace({ ...state.profile, onboarded: true, follows: valid });
      track(skipped ? 'onboarding_skipped' : 'onboarding_completed', { count: valid.length });
    },
    toggle(id: string, location: FollowLocation) {
      const entity = byId(id);
      if (!state.profile || !entity) return;
      const { follows } = state.profile;
      const followed = follows.includes(id);
      replace({
        ...state.profile,
        follows: followed ? follows.filter((ref) => ref !== id) : [...follows, id],
      });
      track(followed ? 'entity_unfollowed' : 'entity_followed', { kind: entity.kind, location });
    },
    remove() {
      if (!state.profile) return;
      save(
        state.profiles.filter((item) => item.id !== state.profile?.id),
        null,
      );
      track('account_removed');
    },
  };

  return {
    actions,
    load,
    getSnapshot: () => state,
    getServerSnapshot: () => initial,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
  };
}
