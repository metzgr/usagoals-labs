'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { useCatalog } from './catalog-context';
import { accountKey, createLocalAccounts } from './account';

export type { Profile } from './account';

type AccountStore = ReturnType<typeof createLocalAccounts>;
type Session = ReturnType<AccountStore['getSnapshot']> & AccountStore['actions'];
const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { byId } = useCatalog();
  const store = useMemo(() => createLocalAccounts(undefined, byId), [byId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);

  useEffect(() => {
    store.load();
    function sync(event: StorageEvent) {
      if (event.key === accountKey || event.key === null) store.load();
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [store]);

  return (
    <SessionContext.Provider value={{ ...state, ...store.actions }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession requires SessionProvider');
  return session;
}
