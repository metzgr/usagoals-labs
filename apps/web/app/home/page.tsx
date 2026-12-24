'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, ChevronDown, Newspaper, SlidersHorizontal } from 'lucide-react';
import { Member } from '@/components/shell';
import { EntityRow, Follow, showDetail } from '@/components/detail';
import { dateLabel } from '@/components/common';
import { createTracker, track } from '@/lib/analytics';
import { useCatalog } from '@/lib/catalog-context';
import type { FeedItem } from '@/lib/catalog';
import { useSession } from '@/lib/session';
import { routes as r } from '@/lib/config';

function Story({ item, position, seen }: { item: FeedItem; position: number; seen: Set<string> }) {
  const { byId, resolveIds, updateById } = useCatalog();
  const trackItem = useMemo(() => createTracker(updateById), [updateById]);
  const ref = useRef<HTMLElement>(null);
  const itemId = item.id;
  const agency = byId(item.agencyId)!;
  const priority = resolveIds(item.entityIds).find((e) => e.id !== agency.id);
  function open() {
    trackItem('feed_item_opened', { itemId, position });
    showDetail(itemId);
  }
  useEffect(() => {
    if (seen.has(itemId)) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry.intersectionRatio >= 0.5)
          timer = setTimeout(() => {
            if (!seen.has(itemId) && !document.hidden && !document.querySelector('dialog[open]')) {
              trackItem('feed_item_impression', { itemId, position });
              seen.add(itemId);
              observer.disconnect();
            }
          }, 1000);
      },
      { threshold: 0.5 },
    );
    observer.observe(ref.current!);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [itemId, position, seen, trackItem]);
  return (
    <article className="box story" ref={ref}>
      <div className="story-top">
        <button className="agency-mark" onClick={() => showDetail(agency.id)}>
          {agency.short || agency.title.charAt(0)}
        </button>
        <div>
          <button onClick={() => showDetail(agency.id)} className="agency-title">
            {agency.title}
          </button>
          <span className="block muted">
            {item.type} · <time dateTime={item.date}>{dateLabel(item.date)}</time>
          </span>
        </div>
        <Follow entity={agency} location="feed" compact />
      </div>
      <h2>
        <button onClick={open}>{item.title}</button>
      </h2>
      <p>{item.summary}</p>
      {priority && (
        <button className="priority" onClick={() => showDetail(priority.id)}>
          <b>{priority.kind}</b>
          {priority.title}
        </button>
      )}
      <div className="story-bottom">
        <span>
          Because you follow{' '}
          {item.reasons.map((e, i) => (
            <span key={e.id}>
              {i > 0 ? ', ' : ''}
              <button onClick={() => showDetail(e.id)}>{e.short || e.title}</button>
            </span>
          ))}
        </span>
        <button
          className="text-link"
          onClick={() => {
            track('source_opened', { location: 'feed' });
            open();
          }}
        >
          <BookOpen size={15} />
          View source
        </button>
      </div>
    </article>
  );
}

function ForYou() {
  const { feedFor, resolveIds, topics } = useCatalog();
  const { profile } = useSession();
  const follows = profile!.follows;
  const items = feedFor(follows);
  const interests = resolveIds(follows);
  const [visible, setVisible] = useState(8);
  const [seen] = useState(() => new Set<string>());
  const viewed = useRef(false);
  useEffect(() => {
    if (!viewed.current) {
      track('feed_viewed', { count: items.length });
      viewed.current = true;
    }
  }, [items.length]);
  return (
    <section className="wrap page feed">
      <div className="section-title">
        <h1>For You</h1>
        <Link href={r.following} className="text-link">
          <SlidersHorizontal size={16} />
          Manage following
        </Link>
      </div>
      <p className="intro">The latest from your interests · Sample data</p>
      <div className="columns">
        <div className="stories">
          {items.length === 0 && (
            <div className="box empty">
              <Newspaper size={32} />
              <h2>Build your feed</h2>
              <p>Follow a topic or agency to see updates here.</p>
              <Link className="btn" href={r.explore}>
                Explore USA Goals <ArrowRight size={16} />
              </Link>
            </div>
          )}
          {items.slice(0, visible).map((item, i) => (
            <Story key={item.id} item={item} position={i + 1} seen={seen} />
          ))}
          {items.length > visible && (
            <button className="btn secondary mx-auto" onClick={() => setVisible((v) => v + 8)}>
              Show more updates <ChevronDown size={17} />
            </button>
          )}
        </div>
        <aside>
          {!!interests.length && (
            <div className="box">
              <h3>
                Following <span className="muted">({interests.length})</span>
              </h3>
              {interests.slice(0, 5).map((e) => (
                <EntityRow key={e.id} entity={e} location="feed" />
              ))}
              <Link className="text-link mt-4" href={r.following}>
                View all following <ArrowRight size={16} />
              </Link>
            </div>
          )}
          {topics.some((t) => !follows.includes(t.id)) && (
            <div className="box">
              <h3>Suggested topics</h3>
              {topics
                .filter((t) => !follows.includes(t.id))
                .slice(0, 3)
                .map((t) => (
                  <EntityRow key={t.id} entity={t} location="feed" />
                ))}
              <Link href={r.explore + '?type=topic'} className="text-link mt-4">
                Explore more <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
export default function Page() {
  return (
    <Member>
      <ForYou />
    </Member>
  );
}
