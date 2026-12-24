'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, ChevronRight, LogOut, PlayCircle } from 'lucide-react';
import { useSession, type Profile } from '@/lib/session';
import type { Entity } from '@/lib/catalog';
import { features, routes as r } from '@/lib/config';
import { useCatalog } from '@/lib/catalog-context';
import { Member } from './shell';

const agencyLabel = (e: Entity) => e.title + (e.short ? ' (' + e.short + ')' : '');
function lookup(value: string, agencies: Entity[]) {
  const needle = value.trim().toLowerCase();
  return agencies.find((e) =>
    [agencyLabel(e), e.title, e.short, ...(e.aliases || [])].some(
      (s) => s?.toLowerCase() === needle,
    ),
  );
}
function ProfileForm({
  profile,
  onSave,
}: {
  profile?: Profile;
  onSave: (name: string, email: string, agencyId: string | null) => void;
}) {
  const { agencies, byId } = useCatalog();
  const { profiles } = useSession();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const agency = byId(profile?.agencyId || '');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name')).trim(),
      email = String(data.get('email')).trim().toLowerCase();
    const value = String(data.get('agency')).trim(),
      selected = lookup(value, agencies);
    if (!name) return setError('Enter a display name.');
    if (!profile && profiles.some((p) => p.email === email))
      return setError('This email already has a profile on this browser. Sign in to continue.');
    if (value && value !== 'Agency not listed' && !selected)
      return setError('Choose an agency from the list, or leave the field blank.');
    setError('');
    onSave(name, email, selected?.id || null);
    if (profile) setSaved(true);
  }
  return (
    <form
      className="stack"
      onSubmit={submit}
      onChange={() => {
        setSaved(false);
        setError('');
      }}
    >
      <label>
        Display name
        <input
          autoComplete="off"
          required
          name="name"
          defaultValue={profile?.name}
          maxLength={60}
          placeholder="Alex Rivera"
        />
      </label>
      <label>
        Work email
        <input
          autoComplete="off"
          type="email"
          required
          name="email"
          readOnly={!!profile}
          defaultValue={profile?.email}
          maxLength={254}
          placeholder="alex@example.org"
        />
      </label>
      <label>
        Agency <span className="muted">(optional)</span>
        <input
          type="search"
          name="agency"
          list="agencies"
          autoComplete="off"
          placeholder="Search by name or abbreviation"
          defaultValue={agency ? agencyLabel(agency) : ''}
        />
        <datalist id="agencies">
          <option value="Agency not listed" />
          {agencies.map((e) => (
            <option key={e.id} value={agencyLabel(e)} />
          ))}
        </datalist>
      </label>
      <small>
        {profile
          ? 'Changing your agency keeps all of your current follows.'
          : 'If your agency isn’t listed, leave this field blank.'}
      </small>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="btn">
        {profile ? 'Save changes' : 'Continue to interests'}{' '}
        {profile ? <Check size={17} /> : <ArrowRight size={18} />}
      </button>
      {saved && <small role="status">Changes saved on this browser.</small>}
    </form>
  );
}

export function Account({ signIn = false }: { signIn?: boolean }) {
  const { create, profiles, signIn: resume, complete, toggle, ready } = useSession();
  const { byId, agencies, topics } = useCatalog();
  const router = useRouter();
  const query = useSearchParams();
  const follow = byId(query.get('follow') || '');
  const next = query.get('next') === r.following ? r.following : r.feed;
  const suffix = follow
    ? '?follow=' + encodeURIComponent(follow.id)
    : next === r.following
      ? '?next=' + encodeURIComponent(next)
      : '';
  function open(p: Profile) {
    resume(p.id);
    if (!p.onboarded) return router.replace(r.interests + suffix);
    if (follow && !p.follows.includes(follow.id)) toggle(follow.id, 'explore');
    router.replace(next);
  }
  function preview() {
    const email = 'preview@usagoals.example';
    const existing = profiles.find((p) => p.email === email);
    if (existing) return open(existing);
    const agency = byId('agency-gsa') ?? agencies[0];
    create('Alex Rivera', email, agency?.id ?? null);
    complete([
      ...(agency ? [agency.id] : []),
      ...topics.slice(0, 3).map((topic) => topic.id),
      ...(follow ? [follow.id] : []),
    ]);
    router.replace(next);
  }
  return (
    <section className="wrap account-grid">
      <div className="aside-art">
        <Image src="/capitol.png" width={660} height={440} alt="" preload />
        <p>The Great Experiment at work.</p>
      </div>
      <div className="box account-box">
        <div className="meta">Local demo account</div>
        <h1>{signIn ? 'Welcome back' : 'Create an account'}</h1>
        <p className="muted">
          {signIn
            ? 'Choose a local profile to continue. Anyone on this browser can open these profiles.'
            : 'Use fictional details. Profiles are stored in this browser and can be opened without a password.'}
        </p>
        {follow && (
          <p className="notice">
            Continue to follow <b>{follow.title}</b>.
          </p>
        )}
        {!ready ? (
          <p>Loading profiles…</p>
        ) : signIn ? (
          <div className="listbox">
            {!profiles.length && <p>No profiles on this browser yet.</p>}
            {profiles.map((p) => (
              <button key={p.id} className="update-row" onClick={() => open(p)}>
                <span>
                  {p.name}
                  <small className="block">{p.email}</small>
                </span>
                <ChevronRight size={20} />
              </button>
            ))}
          </div>
        ) : (
          <ProfileForm
            onSave={(name, email, agencyId) => {
              create(name, email, agencyId);
              router.replace(r.interests + suffix);
            }}
          />
        )}
        {features.sampleFeed && (
          <button className="btn secondary w-full mt-3" disabled={!ready} onClick={preview}>
            <PlayCircle size={18} />
            Open sample feed
          </button>
        )}
        <div className="switch">
          {signIn ? 'New here?' : 'Already have a profile?'}{' '}
          <Link className="text-link" href={(signIn ? r.signUp : r.signIn) + suffix}>
            {signIn ? 'Create an account' : 'Sign in'}
          </Link>
        </div>
      </div>
    </section>
  );
}

function SettingsForm() {
  const { profile, update, signOut, remove } = useSession();
  function leave(deleteProfile = false) {
    if (
      deleteProfile &&
      !window.confirm('Delete this demo profile and its follows from this browser?')
    )
      return;
    if (deleteProfile) remove();
    else signOut();
  }
  return (
    <section className="wrap narrow">
      <div className="section-title">
        <h1>Profile</h1>
        <button className="text-link" onClick={() => leave()}>
          <LogOut size={17} />
          Sign out
        </button>
      </div>
      <div className="box account-box">
        <ProfileForm profile={profile!} onSave={(name, _, id) => update(name, id)} />
        <hr />
        <Link href={r.following} className="update-row">
          Manage following <ChevronRight />
        </Link>
        <Link href={r.interests} className="update-row">
          Edit interests <ChevronRight />
        </Link>
        <div className="mt-6">
          <small>This demo profile is only on this browser. Anyone with access can open it.</small>
        </div>
        <button className="text-link error mt-4" onClick={() => leave(true)}>
          Delete demo profile
        </button>
      </div>
    </section>
  );
}
export function Settings() {
  return (
    <Member>
      <SettingsForm />
    </Member>
  );
}
