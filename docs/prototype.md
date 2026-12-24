# Earlier personalization prototype

An interactive prototype for federal employees to discover agencies, topics, strategic plans, goals and objectives and follow their updates. The sample catalog has 159 followable records and 95 fictional updates. A fresh checkout runs offline with fixtures. The configured development checkout reads the same sample catalog from Databricks Lakebase. See [Lakebase setup](lakebase.md) and the [Apex audit and migration decision](apex-integration.md).

## Run locally

Use Node 22.14 or newer and pnpm 10.33.0. From the workspace root, run

```sh
pnpm install --frozen-lockfile
pnpm dev:prototype
```

Open [localhost:3001](http://localhost:3001). Select **Sign in → Open sample feed** for a populated example, or create a profile. To customize the site identity or hide the sample feed shortcut, edit `apps/web/.env.local` and restart the server. Use [the environment example](../apps/web/.env.example) only if the file does not already exist.

**Use fictional information.** There is no identity verification, password, or server-side access control. Anyone using the same browser profile can open the saved accounts. Signing out retains the profile. To remove one, open the profile menu and select **Delete demo profile**. When local storage is blocked or unreadable, changes last only for the current page session.

## Try a personalization scenario

1. Browse [Explore](http://localhost:3001/explore) while signed out. Search for “GSA forms”, select Objectives and follow **Cut repeat questions on federal forms**.
2. Create a profile with an example email and enter **GSA** as the agency. The agency and the requested objective are preselected. Choose **Technology & AI**, review the optional suggestions and open the feed.
3. Find **A shorter application saves small businesses 18 minutes**. It appears once with several reasons. Open the sample source and navigate through the related priorities.
4. In **Following**, remove GSA. The objective keeps its own subscription, and the employer field stays unchanged. Remove the remaining follows to see the empty state. Adding a new follow repopulates the feed.

## Architecture

This is an independent Next.js App Router and Tailwind application in a pnpm and Turborepo workspace. It follows Makerkit’s personal account routing, configuration and service patterns. It uses Apex’s strategic hierarchy and sample content as references. Topic illustrations and the flag come from the local Apex project. The Capitol illustration was generated for this shell. Oswald and Libre Franklin are bundled locally through Fontsource.

- [Site configuration](../apps/web/lib/config.ts) holds the shared paths, navigation and feature settings.
- [Local accounts](../apps/web/lib/account.ts) and the [session provider](../apps/web/lib/session.tsx) expose the active profile and explicit follows. Browser storage is versioned. The account ID is independent of email or agency.
- [Catalog and feed](../apps/web/lib/catalog.ts) index the selected Lakebase snapshot or [fixtures](../apps/web/lib/fixtures.ts) by stable typed IDs. A strategy represents a whole document. Discovery can surface a plan based on a topic on one of its goals. The feed only matches an update's linked branches. It collects every reason and sorts by publication date and ID.
- [Analytics](analytics.md) documents the development-only in-memory inspector. There is no external product analytics service.
- [Lakebase](lakebase.md) is the current database. The authenticated Labs application runs separately. See the [workspace README](../README.md).

## Verification

```sh
pnpm verify       # lint, type checking, Vitest and production build
pnpm test:e2e:prototype     # Playwright browser journeys and automated axe checks
pnpm start:prototype        # serve the production build after stopping the dev server
```

Playwright uses installed Chrome on macOS when available. Otherwise install Chromium with `pnpm exec playwright install chromium`. Tests start or reuse the local dev server. Set `PLAYWRIGHT_BASE_URL` to test an existing build with the development-only inspector test skipped. Automated accessibility tests cover selected WCAG checks and do not establish compliance.
