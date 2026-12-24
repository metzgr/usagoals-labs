'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ArrowRight, BookmarkCheck, Compass, LayoutList, UserRound, X, Info } from 'lucide-react';
import { useSession } from '@/lib/session';
import { routes as r, site, navigation } from '@/lib/config';

function Brand() {
  return (
    <Link className="brand" href={r.welcome}>
      <svg width="49" height="38" viewBox="0 0 49 38" aria-hidden="true">
        <path
          fill="currentColor"
          d="M14.5 0 18 10H29L20 16.6 23.5 27 14.5 20.5 5.5 27 9 16.6 0 10H11Z"
        />
        <path
          fill="#de361f"
          d="M22 2H49L46 8H24ZM30 12H44L41 18H24ZM26 22H39L36 28H28ZM4 32h30l-3 6H1Z"
        />
      </svg>
      {site.name}
    </Link>
  );
}

const icons = [LayoutList, Compass, BookmarkCheck];
export function Header() {
  const { profile, ready, storageError } = useSession();
  const path = usePathname();
  const info = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div className="strip">
        <div className="wrap flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Image src="/flag.svg" width={17} height={12} alt="" /> USA Goals Labs{' '}
            <span aria-hidden="true">·</span> Prototype
          </span>
          <button onClick={() => info.current?.showModal()}>
            About this demo <Info size={14} />
          </button>
        </div>
      </div>
      <dialog className="modal" ref={info} aria-label="About this demo">
        <button className="close" aria-label="Close" onClick={() => info.current?.close()}>
          <X />
        </button>
        <h2>About this demo</h2>
        <p>
          USA Goals Labs is a prototype for exploring federal priorities. Updates, objectives and
          examples use sample data. They are not official statements of progress.
        </p>
        <p>
          Use fictional information. Demo profiles are saved on this device and anyone using this
          browser can open them. There is no password or live account service.
        </p>
      </dialog>
      <header>
        <div className="wrap header-inner">
          <Brand />
          <nav aria-label="Main">
            {navigation.map(({ href, label }, i) => {
              const Icon = icons[i];
              return (
                <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
                  <Icon size={18} />
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className="actions">
            {profile ? (
              <Link href={r.profile} className="profile-link">
                <span className="avatar">{profile.name.slice(0, 1).toUpperCase()}</span>
                <span className="name">{profile.name}</span>
                <span className="sr-only">Profile</span>
              </Link>
            ) : (
              <>
                <Link href={r.signIn} className="signin">
                  <UserRound size={16} /> Sign in
                </Link>
                <Link className="btn small dark" href={r.signUp}>
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      {ready && storageError && (
        <div className="warning" role="alert">
          Browser storage is unavailable. Changes may be lost on reload.
        </div>
      )}
    </>
  );
}

export function Footer() {
  return (
    <footer>
      <div className="wrap flex flex-wrap items-center justify-between gap-2">
        <span>USA Goals Labs</span>
        <span>Prototype · Sample data</span>
      </div>
    </footer>
  );
}

export function Member({
  children,
  setup = false,
}: {
  children: React.ReactNode;
  setup?: boolean;
}) {
  const { ready, profile, profiles } = useSession();
  const router = useRouter();
  const path = usePathname();
  const target = !profile
    ? (profiles.length ? r.signIn : r.signUp) + '?next=' + encodeURIComponent(path)
    : !profile.onboarded && !setup
      ? r.interests
      : null;
  const hadSession = useRef(false);
  useEffect(() => {
    if (profile) hadSession.current = true;
    if (ready && target) router.replace(!profile && hadSession.current ? r.welcome : target);
  }, [target, ready, profile, router]);
  if (!ready || target || !profile)
    return (
      <p className="loading" role="status">
        Opening your workspace…
      </p>
    );
  return <div key={profile.id}>{children}</div>;
}

export function WelcomeActions() {
  const { profile } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (profile) router.replace(profile.onboarded ? r.feed : r.interests);
  }, [profile, router]);
  return (
    <div className="button-row">
      <Link className="btn" href={profile ? r.feed : r.signUp}>
        {profile ? 'Go to your feed' : 'Create an account'} <ArrowRight size={19} />
      </Link>
      <Link className="btn secondary" href={r.explore}>
        <Compass size={19} /> Explore USA Goals
      </Link>
    </div>
  );
}
