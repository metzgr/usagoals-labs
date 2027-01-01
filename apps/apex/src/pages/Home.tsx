import {
  Globe,
  LayoutGrid,
  LogOut,
  Megaphone,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { ArtworkConveyor, preloadArtwork } from "@/components/home/ArtworkConveyor";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PageLoadingSpinner } from "@/components/ui/loading-spinner";

type HomepagePhase = "loading" | "exiting" | "ready";

const HOMEPAGE_LOAD_TIMEOUT_MS = 10_000;
const HOMEPAGE_LOADER_EXIT_MS = 180;
const HOMEPAGE_FONT_REQUESTS = [
  "700 16px Manuka",
  "600 16px franklin-gothic-condensed",
  "400 16px franklin-gothic",
  "italic 400 16px century-old-style-std",
];

let homepageAssetsReady = false;
let homepageAssetsPromise: Promise<void> | undefined;

function waitWithTimeout(work: Promise<void>): Promise<void> {
  return new Promise((resolve) => {
    const timeout = window.setTimeout(resolve, HOMEPAGE_LOAD_TIMEOUT_MS);
    void work.catch(() => undefined).then(() => {
      window.clearTimeout(timeout);
      resolve();
    });
  });
}

function preloadHomepageAssets(): Promise<void> {
  if (homepageAssetsReady) return Promise.resolve();
  if (homepageAssetsPromise) return homepageAssetsPromise;

  const fontLoads = document.fonts
    ? Promise.allSettled(
        HOMEPAGE_FONT_REQUESTS.map((font) => document.fonts.load(font))
      ).then(() => document.fonts.ready)
    : Promise.resolve();
  homepageAssetsPromise = waitWithTimeout(
    Promise.all([fontLoads, preloadArtwork()]).then(() => undefined)
  ).then(() => {
    homepageAssetsReady = true;
  });

  return homepageAssetsPromise;
}

type HomepageAction = {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  href?: string;
};

const HOMEPAGE_ACTIONS: HomepageAction[] = [
  {
    title: "Explore",
    subtitle:
      "Browse plans, goals, measures, and Administration wins",
    icon: LayoutGrid,
    href: "/explore",
  },
  {
    title: "Analyze",
    subtitle:
      "Use AI to compare priorities, uncover connections, and surface gaps",
    icon: Globe,
  },
  {
    title: "Mobilize",
    subtitle:
      "Generate briefs and presentations for coordinating stakeholders",
    icon: Megaphone,
  },
];

const cardClass =
  "home-action group flex w-full items-center bg-muted/60 text-foreground transition-colors duration-200 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background";

function HomepageNav() {
  const { authenticationEnabled, displayName, initials, team, logout } = useAuth();
  const [signOutState, setSignOutState] = useState<"idle" | "pending" | "failed">("idle");
  const pending = signOutState === "pending";

  async function signOut() {
    if (pending) return;
    setSignOutState("pending");
    try {
      await logout();
    } catch {
      setSignOutState("failed");
    }
  }

  return (
    <header className="home-nav bg-background" aria-label="Homepage navigation">
      <div className="flex items-center justify-end gap-3 px-6 sm:px-10">
        {authenticationEnabled && (
          <div className="mr-auto flex min-w-0 items-center gap-3">
            <Avatar className="border border-input p-0.5" aria-hidden="true">
              <AvatarFallback className="bg-gold font-cond text-base font-semibold leading-none text-foreground">
                {initials || <UserRound className="size-5" />}
              </AvatarFallback>
            </Avatar>
            <div className="sr-only sm:not-sr-only sm:min-w-0">
              <p className="truncate text-sm font-semibold leading-5">
                <span className="sr-only">Signed in as </span>
                {displayName || "Account"}
              </p>
              <p className="text-xs leading-4 text-muted-foreground">
                {team?.role === "team_admin" ? "Team Administrator" : "Reader"}
              </p>
            </div>
          </div>
        )}
        {signOutState === "failed" && (
          <p role="alert" className="text-sm text-red-900">
            Couldn’t sign out. Try again.
          </p>
        )}
        {authenticationEnabled && (
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0 gap-2 md:h-10"
            onClick={signOut}
            disabled={pending}
            aria-busy={pending}
          >
            <LogOut className="size-4" aria-hidden="true" />
            {pending ? "Signing out…" : "Sign out"}
          </Button>
        )}
      </div>
    </header>
  );
}

function HomepageActionCard({ action }: { action: HomepageAction }) {
  const Icon = action.icon;
  const content = (
    <>
      <span className="home-action-icon flex shrink-0 items-center justify-center rounded-full bg-white transition-colors duration-200 group-hover:bg-foreground group-hover:text-white">
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>
      <span className="home-action-copy min-w-0">
        <span className="home-action-title block font-cond font-semibold">
          {action.title}
        </span>
        <span className="home-action-description block text-muted-foreground">
          {action.subtitle}
        </span>
      </span>
    </>
  );

  if (action.href) {
    return (
      <Link
        to={action.href}
        className={`${cardClass} cursor-pointer`}
      >
        {content}
      </Link>
    );
  }

  return (
    <button type="button" disabled className={`${cardClass} cursor-default`}>
      {content}
    </button>
  );
}

function WordmarkPart({ children }: { children: string }) {
  return (
    <span className="home-wordmark-part" data-word={children}>
      <span className="title-reveal block">{children}</span>
    </span>
  );
}

export default function Home() {
  const [phase, setPhase] = useState<HomepagePhase>(() =>
    typeof document === "undefined" || homepageAssetsReady ? "ready" : "loading"
  );

  useEffect(() => {
    if (phase === "ready") return;

    let active = true;
    let exitTimer: number | undefined;

    void preloadHomepageAssets().then(() => {
      if (!active) return;
      setPhase("exiting");
      exitTimer = window.setTimeout(() => {
        if (active) setPhase("ready");
      }, HOMEPAGE_LOADER_EXIT_MS);
    });

    return () => {
      active = false;
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
    };
  }, []);

  if (phase !== "ready") {
    return (
      <PageLoadingSpinner
        className={`!min-h-[calc(100dvh-1.5rem)] transition-[opacity,transform] duration-150 ease-in motion-reduce:transition-none ${
          phase === "exiting" ? "scale-[0.98] opacity-0" : "scale-100 opacity-100"
        }`}
      />
    );
  }

  return (
    <div className="homepage flex min-h-[calc(100dvh-1.5rem)] flex-col overflow-clip bg-background">
      <div className="rise-in [animation-delay:40ms]">
        <HomepageNav />
      </div>
      <section className="flex flex-1 flex-col">
        <div className="home-hero flex basis-0 grow flex-col items-center justify-center text-center">
          <div className="home-wordmark-row relative flex w-full justify-center overflow-hidden">
            <ArtworkConveyor />
            <h1
              aria-label="USA Goals"
              className="home-wordmark relative isolate font-manuka font-bold uppercase leading-[0.82] tracking-[-0.0075em] text-foreground"
            >
              <WordmarkPart>USA</WordmarkPart>{" "}
              <WordmarkPart>Goals</WordmarkPart>
            </h1>
          </div>
          <p className="home-tagline rise-in px-4 font-schoolbook italic leading-[1.15] tracking-[-0.05em] text-foreground [animation-delay:180ms]">
            The Great Experiment at work
          </p>
        </div>
        <div className="rise-in border-t border-taupe-400/70 [animation-delay:260ms]">
          <div className="home-actions mx-auto grid max-w-5xl divide-taupe-400/70">
            {HOMEPAGE_ACTIONS.map((action, index) => (
              <div
                key={action.title}
                className="rise-in flex"
                style={{ animationDelay: `${320 + index * 60}ms` }}
              >
                <HomepageActionCard action={action} />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
