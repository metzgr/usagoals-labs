'use client';
import { useCatalog } from '@/lib/catalog-context';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Star, ArrowUpRight } from 'lucide-react';
import { WelcomeActions } from '@/components/shell';
import { TopicArt } from '@/components/common';
import { routes } from '@/lib/config';

export default function Welcome() {
  const { topics } = useCatalog();
  return (
    <>
      <section className="wrap hero">
        <div className="hero-copy">
          <div className="stars" aria-hidden="true">
            {[1, 2, 3].map((i) => (
              <Star key={i} fill="currentColor" strokeWidth={0} />
            ))}
          </div>
          <h1>
            Federal goals.
            <br />
            <span>Your feed.</span>
          </h1>
          <p>
            Follow agencies, strategies, and objectives. Get the updates that matter to your work in
            one place.
          </p>
          <WelcomeActions />
        </div>
        <Image
          alt=""
          src="/capitol.png"
          className="capitol"
          width={1536}
          height={1024}
          sizes="(max-width: 760px) 95vw, 56vw"
          preload
        />
      </section>
      <section className="discovery">
        <div className="wrap">
          <div className="section-title">
            <h2>Explore by topic</h2>
            <Link className="text-link" href={routes.explore + '?type=topic'}>
              View all topics <ArrowRight size={17} />
            </Link>
          </div>
          <div className="topic-grid">
            {topics.slice(0, 6).map((t) => (
              <Link
                key={t.id}
                className="topic"
                href={routes.explore + '?topic=' + encodeURIComponent(t.id)}
              >
                <ArrowUpRight className="corner" size={18} />
                <TopicArt entity={t} />
                <span>{t.title}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
