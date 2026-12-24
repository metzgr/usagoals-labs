import type { Metadata } from 'next';
import { connection } from 'next/server';
import type { CatalogSnapshot } from '@/lib/catalog';
import { CatalogProvider } from '@/lib/catalog-context';
import { Suspense } from 'react';
import { SessionProvider } from '@/lib/session';
import { site } from '@/lib/config';
import { Header, Footer } from '@/components/shell';
import { DetailPanel } from '@/components/detail';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: site.title,
  description: site.description,
  robots: { index: false, follow: false },
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  let snapshot: CatalogSnapshot | undefined;
  if (process.env.USAGOALS_CATALOG === 'lakebase') {
    await connection();
    const { loadCatalog } = await import('@/db/load');
    snapshot = await loadCatalog();
  }
  return (
    <html lang="en">
      <body>
        <CatalogProvider snapshot={snapshot}>
          <SessionProvider>
            <a className="skip" href="#main">
              Skip to content
            </a>
            <Header />
            <main id="main" tabIndex={-1}>
              <Suspense fallback={<p className="loading">Loading…</p>}>{children}</Suspense>
            </main>
            <Footer />
            <Suspense>
              <DetailPanel />
            </Suspense>
          </SessionProvider>
        </CatalogProvider>
      </body>
    </html>
  );
}
