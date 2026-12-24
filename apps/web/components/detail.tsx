'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ArrowUpRight, Check, ChevronRight, Plus, X } from 'lucide-react';
import type { Entity, Update } from '@/lib/catalog';
import { useCatalog } from '@/lib/catalog-context';
import { useSession } from '@/lib/session';
import { track } from '@/lib/analytics';
import { routes } from '@/lib/config';
import { dateLabel, SymbolIcon } from './common';

export function showDetail(id: string) {
  const url = new URL(window.location.href);
  const replace = url.searchParams.has('detail');
  url.searchParams.set('detail', id);
  if (replace) window.history.replaceState(null, '', url);
  else window.history.pushState(null, '', url);
}
function dismiss() {
  const url = new URL(window.location.href);
  url.searchParams.delete('detail');
  window.history.replaceState(null, '', url);
}

export function Follow({
  entity: e,
  location,
  compact = false,
}: {
  entity: Entity;
  location: 'explore' | 'following' | 'detail' | 'feed';
  compact?: boolean;
}) {
  const { profile, toggle } = useSession();
  const selected = profile?.follows.includes(e.id);
  const className = 'follow' + (compact ? ' compact' : '') + (selected ? ' selected' : '');
  const label = (selected ? 'Unfollow ' : 'Follow ') + e.title;
  const contents = (
    <>
      {selected ? <Check size={17} /> : <Plus size={17} />}
      {!compact && (selected ? 'Following' : 'Follow')}
    </>
  );
  if (!profile)
    return (
      <Link
        className={className}
        aria-label={label}
        title={label}
        href={routes.signUp + '?follow=' + encodeURIComponent(e.id)}
      >
        {contents}
      </Link>
    );
  return (
    <button
      className={className}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={() => toggle(e.id, location)}
    >
      {contents}
    </button>
  );
}

export function EntityRow({
  entity: e,
  location = 'detail',
}: {
  entity: Entity;
  location?: 'feed' | 'detail';
}) {
  return (
    <div className="entity-row">
      <button className="row-main" onClick={() => showDetail(e.id)}>
        <SymbolIcon entity={e} />
        <span>
          <span className="meta">{e.kind}</span>
          {e.short || e.title}
        </span>
      </button>
      <Follow entity={e} location={location} compact />
    </div>
  );
}

function Related({ title, items }: { title: string; items: Entity[] }) {
  if (!items.length) return null;
  return (
    <section className="related">
      <h3>{title}</h3>
      {items.map((e) => (
        <EntityRow key={e.id} entity={e} />
      ))}
    </section>
  );
}

function RecordDetail({ entity: e }: { entity: Entity }) {
  const { ancestors, entities, feedFor, searchCatalog, resolveIds } = useCatalog();
  const parents = ancestors(e.id).reverse();
  const children =
    e.kind === 'topic'
      ? searchCatalog({ topicId: e.id, kind: 'goal' })
      : entities.filter((t) => t.parentId === e.id);
  const items = feedFor([e.id]);
  return (
    <>
      <SymbolIcon entity={e} />
      <p className="meta">
        {e.kind}
        {e.short ? ' · ' + e.short : ''}
      </p>
      <h2 id="detail-title">{e.title}</h2>
      <p>{e.summary}</p>
      <Follow entity={e} location="detail" />
      <Related title="Part of" items={parents} />
      <Related
        title={e.kind === 'topic' ? 'Related goals' : 'In this ' + e.kind}
        items={children}
      />
      <Related title="Topics" items={resolveIds(e.topicIds || [])} />
      {!!items.length && (
        <section className="related">
          <h3>Recent updates</h3>
          {items.slice(0, 5).map((u) => (
            <button className="update-row" key={u.id} onClick={() => showDetail(u.id)}>
              <span>
                <span className="meta">{dateLabel(u.date)}</span>
                {u.title}
              </span>
              <ChevronRight size={18} />
            </button>
          ))}
        </section>
      )}
      {e.sourceUrl && <SourceLink url={e.sourceUrl} />}
    </>
  );
}
function SourceLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      className="text-link mt-5"
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track('source_opened', { location: 'detail' })}
    >
      View original source <ArrowUpRight size={16} />
    </a>
  );
}
function UpdateDetail({ update: u }: { update: Update }) {
  const { resolveIds } = useCatalog();
  return (
    <>
      <p className="meta">
        {u.type} · {dateLabel(u.date)}
      </p>
      <h2 id="detail-title">{u.title}</h2>
      <p>{u.summary}</p>
      <div className="source">
        <b>Source · Sample data</b>
        <p>{u.source}</p>
        {u.sourceUrl ? (
          <SourceLink url={u.sourceUrl} />
        ) : (
          <small>Illustrative update for this prototype.</small>
        )}
      </div>
      <Related
        title="Related priorities"
        items={resolveIds([...new Set([u.agencyId, ...u.entityIds])])}
      />
    </>
  );
}

export function DetailPanel() {
  const { byId, updateById } = useCatalog();
  const id = useSearchParams().get('detail');
  const dialog = useRef<HTMLDialogElement>(null);
  const open = !!id;
  useEffect(() => {
    if (!open) return;
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, [open]);
  useEffect(() => {
    if (id) {
      dialog.current?.scrollTo(0, 0);
      dialog.current?.querySelector('button')?.focus();
    }
  }, [id]);
  if (!id) return null;
  const entity = byId(id),
    update = updateById(id);
  return (
    <dialog
      ref={dialog}
      className="panel"
      aria-labelledby="detail-title"
      onCancel={dismiss}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div className="panel-content">
        <button className="close" aria-label="Close details" onClick={dismiss}>
          <X size={21} />
        </button>
        {entity ? (
          <RecordDetail entity={entity} />
        ) : update ? (
          <UpdateDetail update={update} />
        ) : (
          <h2 id="detail-title">This item is unavailable</h2>
        )}
      </div>
    </dialog>
  );
}
