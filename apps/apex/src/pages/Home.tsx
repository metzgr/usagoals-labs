import {
  Globe,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { ArtworkConveyor } from "@/components/home/ArtworkConveyor";
import { Button } from "@/components/ui/button";
import { PageLoadingSpinner } from "@/components/ui/loading-spinner";
import artworkAssets from "virtual:artwork-manifest";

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

function preloadImage(source: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();

    image.decoding = "async";
    image.addEventListener(
      "load",
      () => {
        void image.decode().catch(() => undefined).then(() => resolve());
      },
      { once: true }
    );
    image.addEventListener("error", () => resolve(), { once: true });
    image.src = source;
  });
}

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
  const imageLoads = Promise.all(artworkAssets.map(preloadImage));
  const rendererLoad = import("three").then(() => undefined);

  homepageAssetsPromise = waitWithTimeout(
    Promise.all([fontLoads, imageLoads, rendererLoad]).then(() => undefined)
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
  "group flex h-full w-full flex-col items-center rounded-none bg-muted/60 px-5 pb-5 pt-7 text-center text-foreground shadow-none transition-colors duration-200 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background";

const REVIEW_URL = "https://touchpoints.app.cloud.gov/touchpoints/2e76e855/submit";

function HomepageNav() {
  return (
    <header className="bg-background py-4" aria-label="Homepage navigation">
      <div className="flex items-center justify-end px-6 sm:px-10">
        <Button asChild variant="outline" className="shrink-0 gap-2">
          <a href={REVIEW_URL} target="_blank" rel="noopener noreferrer">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            Review
          </a>
        </Button>
      </div>
    </header>
  );
}

function HomepageActionCard({ action }: { action: HomepageAction }) {
  const Icon = action.icon;
  const content = (
    <span className="block">
      <span className="mx-auto mb-4 flex size-9 items-center justify-center rounded-full bg-white text-xs font-semibold text-foreground transition-colors duration-200 group-hover:bg-foreground group-hover:text-white">
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>
      <span className="block font-cond text-[22px] font-semibold leading-[30px]">
        {action.title}
      </span>
      <span className="mt-1 block max-w-sm text-[15px] leading-[22px] text-muted-foreground">
        {action.subtitle}
      </span>
    </span>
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
        className={`!min-h-[calc(100vh-1.5rem)] transition-[opacity,transform] duration-150 ease-in motion-reduce:transition-none ${
          phase === "exiting" ? "scale-[0.98] opacity-0" : "scale-100 opacity-100"
        }`}
      />
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-1.5rem)] flex-col bg-background">
      <div className="rise-in [animation-delay:40ms]">
        <HomepageNav />
      </div>
      <section className="flex flex-1 flex-col px-6 sm:px-10">
        <div className="flex flex-1 items-center justify-center md:-translate-y-7">
          <div className="w-full text-center">
            <div className="relative -mx-6 flex w-[calc(100%+3rem)] items-center justify-center overflow-hidden py-2 sm:-mx-10 sm:w-[calc(100%+5rem)]">
              <ArtworkConveyor />
              <div className="relative z-20 w-fit">
                <h1
                  aria-label="USA Goals"
                  className="relative z-10 pb-[0.08em] font-manuka text-[clamp(7rem,18vw,18rem)] font-bold uppercase leading-[0.82] tracking-[-0.0075em] text-foreground"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 right-[0.18em] z-0 block bg-background"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-[0.13em] top-[0.05em] z-0 block h-[0.32em] w-[0.07em] bg-background"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[0.24em] right-[0.13em] z-0 block h-[0.18em] w-[0.07em] bg-background"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 z-10 block text-background [-webkit-text-stroke:clamp(0.25rem,0.55vw,0.625rem)_hsl(var(--background))]"
                  >
                    USA Goals
                  </span>
                  <span aria-hidden="true" className="relative z-20 block overflow-hidden">
                    <span className="title-reveal block">USA Goals</span>
                  </span>
                </h1>
              </div>
            </div>
            <p className="rise-in mt-[clamp(0.5rem,1vw,1rem)] font-schoolbook text-[clamp(1.1875rem,1.8vw,1.875rem)] italic leading-[1.15] tracking-[-0.05em] text-foreground [animation-delay:180ms]">
              The Great Experiment at work.
            </p>
          </div>
        </div>
        <div className="rise-in relative -mx-6 w-[calc(100%+3rem)] border-t border-taupe-400/70 pb-16 sm:-mx-10 sm:w-[calc(100%+5rem)] md:-mt-16 md:h-[19rem] md:pb-0 [animation-delay:260ms]">
          <div className="mx-auto grid h-full w-full max-w-5xl grid-cols-1 gap-0 divide-y divide-taupe-400/70 md:grid-cols-3 md:divide-x md:divide-y-0">
            {HOMEPAGE_ACTIONS.map((action, index) => (
              <div
                key={action.title}
                className="rise-in h-full px-2 pt-2"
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
