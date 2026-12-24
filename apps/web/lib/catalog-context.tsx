'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createCatalog, fixtureCatalog, type CatalogSnapshot } from './catalog';

const CatalogContext = createContext<typeof fixtureCatalog | null>(null);

export function CatalogProvider({
  snapshot,
  children,
}: {
  snapshot?: CatalogSnapshot;
  children: ReactNode;
}) {
  const catalog = useMemo(() => (snapshot ? createCatalog(snapshot) : fixtureCatalog), [snapshot]);
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error('useCatalog requires CatalogProvider');
  return catalog;
}
