'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react';
import { Member } from '@/components/shell';
import { SymbolIcon, TopicArt } from '@/components/common';
import { useSession } from '@/lib/session';
import { useCatalog } from '@/lib/catalog-context';
import type { Entity } from '@/lib/catalog';
import { routes as r } from '@/lib/config';
import { track } from '@/lib/analytics';

function Interests() {
  const { agencies, resolveIds, topics, byId, suggestPriorities, ancestors } = useCatalog();
  const { profile, complete } = useSession();
  const { agencyId, follows, onboarded } = profile!;
  const query = useSearchParams();
  const pending = byId(query.get('follow') || '');
  const agency = byId(agencyId || '');
  const router = useRouter();
  const initial = [...new Set([...follows, ...(pending ? [pending.id] : [])])];
  const [ids, setIds] = useState(() =>
    agency && !onboarded ? [...new Set([agency.id, ...initial])] : initial,
  );
  const [step, setStep] = useState(0);
  const [suggested, setSuggested] = useState<Entity[]>([]);
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      track('onboarding_started');
    }
  }, []);
  const picked = resolveIds(ids);
  function toggle(id: string) {
    setIds((current) =>
      current.includes(id) ? current.filter((key) => key !== id) : [...current, id],
    );
  }
  function finish(skip = false) {
    if (!skip || !onboarded) complete(skip ? initial : ids, skip);
    router.replace(query.get('next') === r.following ? r.following : r.feed);
  }
  function move(i: number) {
    if (step === 0) setSuggested(suggestPriorities(ids));
    setStep(i);
    window.scrollTo(0, 0);
    document.getElementById('step-title')?.focus();
  }
  const check = (selected: boolean) => (
    <span className="pick-icon">{selected ? <Check size={18} /> : <Plus size={18} />}</span>
  );
  function pick(e: Entity) {
    const selected = ids.includes(e.id);
    const parent = ancestors(e.id).find((t) => t.kind === 'agency');
    return (
      <button key={e.id} className="pick" aria-pressed={selected} onClick={() => toggle(e.id)}>
        <SymbolIcon entity={e} />
        <span>
          <span className="meta">
            {parent?.short ? parent.short + ' · ' : ''}
            {e.id === agencyId ? 'Your agency' : e.kind}
          </span>
          {e.title}
        </span>
        {check(selected)}
      </button>
    );
  }
  return (
    <section className="wrap setup">
      <div className="flex justify-between items-center">
        <span className="meta">Personalize your feed · {step + 1} of 3</span>
        <button className="text-link" onClick={() => finish(true)}>
          {onboarded ? 'Cancel' : 'Skip for now'}
        </button>
      </div>
      <div className="progress">
        <div style={{ width: ((step + 1) * 100) / 3 + '%' }} />
      </div>
      <h1 id="step-title" tabIndex={-1}>
        {['What interests you?', 'Choose your priorities', 'Review your follows'][step]}
      </h1>
      {step === 0 && (
        <>
          <p>Choose agencies and topics to follow. You can change these anytime.</p>
          {pending && <p className="notice">From Explore · {pending.title}</p>}
          <div className="agency-picks">
            {[
              ...new Set([
                ...(agency ? [agency] : []),
                ...picked.filter((e) => e.kind === 'agency'),
              ]),
            ].map(pick)}
            <select aria-label="Add an agency" value="" onChange={(e) => toggle(e.target.value)}>
              <option value="" disabled>
                + Add an agency
              </option>
              {agencies
                .filter((e) => !ids.includes(e.id) && agencyId !== e.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
            </select>
          </div>
          <div className="topic-grid">
            {topics.map((t) => (
              <button
                key={t.id}
                aria-pressed={ids.includes(t.id)}
                className="topic"
                onClick={() => toggle(t.id)}
              >
                {check(ids.includes(t.id))}
                <TopicArt entity={t} />
                {t.title}
              </button>
            ))}
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <p>
            Follow a whole strategy, or focus on a goal or objective. These suggestions are
            optional.
          </p>
          <div className="picks">{suggested.map(pick)}</div>
        </>
      )}
      {step === 2 && (
        <>
          <p>
            {picked.length
              ? 'Your feed will include updates from these interests.'
              : 'No interests selected. You can follow something later in Explore.'}
          </p>
          <div className="picks">
            {picked.map((e) => (
              <div key={e.id} className="pick">
                <SymbolIcon entity={e} />
                <span>
                  <span className="meta">{e.kind}</span>
                  {e.title}
                </span>
                <button onClick={() => toggle(e.id)} aria-label={'Remove ' + e.title}>
                  <X size={18} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="setup-actions">
        {step > 0 && (
          <button className="text-link" onClick={() => move(step - 1)}>
            <ArrowLeft size={16} />
            Back
          </button>
        )}
        <span className="muted ml-auto">{picked.length} selected</span>
        <button className="btn" onClick={() => (step < 2 ? move(step + 1) : finish())}>
          {step === 2 ? 'View my feed' : 'Continue'}
          <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );
}
export default function Page() {
  return (
    <Member setup>
      <Interests />
    </Member>
  );
}
