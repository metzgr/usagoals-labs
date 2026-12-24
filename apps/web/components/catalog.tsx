'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { useCatalog } from '@/lib/catalog-context';
import type { Kind } from '@/lib/catalog';
import { useSession } from '@/lib/session';
import { routes as r } from '@/lib/config';
import { track } from '@/lib/analytics';
import { kinds, labels, SymbolIcon } from './common';
import { Follow, showDetail } from './detail';
import { Member } from './shell';

const size = 12;
function Catalog({ following = false }: { following?: boolean }) {
  const { ancestors, searchCatalog, agencies, topics } = useCatalog();
  const url = useSearchParams();
  const { profile } = useSession();
  const query = url.get('q') || '';
  const topicId = topics.find((t) => t.id === url.get('topic'))?.id;
  const agencyId = agencies.find((a) => a.id === url.get('agency'))?.id;
  const kind = kinds.find((k) => k === url.get('type'));
  const location = following ? 'following' : 'explore';
  const matches = searchCatalog({ query, agencyId, topicId }).filter(
    (e) => !following || profile?.follows.includes(e.id),
  );
  const results = matches.filter((e) => !kind || e.kind === kind);
  const count = results.length;
  const pages = Math.max(1, Math.ceil(count / size));
  const page = Math.min(pages, Math.max(1, parseInt(url.get('page') || '') || 1));
  const visible = results.slice((page - 1) * size, page * size);
  const empty = following && !profile?.follows.length;
  const filtered = !!(query || agencyId || topicId || kind);
  useEffect(() => {
    if (!query.trim() || following) return;
    const timer = setTimeout(() => track('explore_searched', { count }), 500);
    return () => clearTimeout(timer);
  }, [query, count, following]);

  function change(key: string, value: string) {
    const target = new URL(window.location.href);
    const params = target.searchParams;
    if (!key) target.search = '';
    else {
      params.delete('page');
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (key === 'q') window.history.replaceState(null, '', target);
    else {
      window.history.pushState(null, '', target);
      if (key === 'page') window.scrollTo(0, 0);
      else
        track('filter_applied', {
          location,
          kind: key === 'type' ? (value as Kind) || 'all' : kind || 'all',
        });
    }
  }
  return (
    <section className="wrap page">
      <div className="section-title">
        <h1>{following ? 'Following' : 'Explore'}</h1>
        {following && (
          <Link className="text-link" href={r.interests}>
            Edit interests <ArrowRight size={16} />
          </Link>
        )}
      </div>
      <p className="intro">
        {following
          ? 'Manage the agencies, topics, and priorities that shape your feed.'
          : 'Discover federal priorities and follow the ones that matter to you.'}
      </p>
      {!empty && (
        <>
          <div className="filters">
            <label className="search">
              <Search size={19} />
              <input
                aria-label="Search catalog"
                type="search"
                placeholder="Search federal priorities"
                value={query}
                onChange={(e) => change('q', e.target.value)}
              />
            </label>
            <select
              aria-label="Filter by agency"
              value={agencyId || ''}
              onChange={(e) => change('agency', e.target.value)}
            >
              <option value="">All agencies</option>
              {agencies.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.short ? e.short + ' · ' : ''}
                  {e.title}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by topic"
              value={topicId || ''}
              onChange={(e) => change('topic', e.target.value)}
            >
              <option value="">All topics</option>
              {topics.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </div>
          <div className="tabs" role="group" aria-label="Content type">
            <button aria-pressed={!kind} onClick={() => change('type', '')}>
              All <span>{matches.length}</span>
            </button>
            {kinds.map((k) => (
              <button key={k} aria-pressed={kind === k} onClick={() => change('type', k)}>
                {labels[k]} <span>{matches.filter((e) => e.kind === k).length}</span>
              </button>
            ))}
          </div>
          <div className="results-summary">
            <span aria-live="polite">{count === 1 ? '1 result' : count + ' results'}</span>
            {filtered && (
              <button className="text-link" onClick={() => change('', '')}>
                <X size={14} />
                Clear filters
              </button>
            )}
          </div>
        </>
      )}
      {count > 0 ? (
        <div className="results">
          {visible.map((e) => {
            const agency = ancestors(e.id).find((t) => t.kind === 'agency');
            return (
              <article key={e.id} className="box record">
                <div className="flex items-center justify-between gap-2">
                  <SymbolIcon entity={e} />
                  <Follow entity={e} location={location} />
                </div>
                <div className="meta">
                  {e.kind}
                  {agency ? ' · ' + (agency.short || agency.title) : e.short ? ' · ' + e.short : ''}
                </div>
                <h2>
                  <button onClick={() => showDetail(e.id)}>
                    {e.title}
                    <ChevronRight size={19} />
                  </button>
                </h2>
                <p>{e.summary}</p>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="box empty">
          <SlidersHorizontal />
          <h2>{empty ? 'You aren’t following anything yet' : 'No matches found'}</h2>
          {empty ? (
            <Link href={r.explore} className="btn">
              Explore USA Goals <ArrowRight size={17} />
            </Link>
          ) : (
            <button className="text-link" onClick={() => change('', '')}>
              Clear filters and search
            </button>
          )}
        </div>
      )}
      {pages > 1 && (
        <div className="pager">
          <button
            disabled={page === 1}
            className="text-link"
            onClick={() => change('page', String(page - 1))}
          >
            <ChevronLeft size={18} />
            Previous
          </button>
          <span>
            Page {page} of {pages}
          </span>
          <button
            disabled={page === pages}
            className="text-link"
            onClick={() => change('page', String(page + 1))}
          >
            Next
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </section>
  );
}
export function Explore() {
  return <Catalog />;
}
export function Following() {
  return (
    <Member>
      <Catalog following />
    </Member>
  );
}
