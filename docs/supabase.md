# Connecting USA Goals to Supabase later

> This is a design note for the earlier browser profile prototype. The active gateway uses Supabase Auth for email and password login, with codes for signup and recovery. See the [current setup and release commands](../README.md).

The [demo account store](../apps/web/lib/account.ts) saves profiles and follows under `usagoals:accounts:v1` in local storage, falling back to memory. Anyone using the same browser profile can access the demo accounts. Use fictional details and start fresh when real accounts launch.

## 1. Replace the demo session

This standalone Next.js prototype needs no Supabase keys. When implementing the adapter, follow [Makerkit's environment guide](https://makerkit.dev/docs/next-supabase-turbo/configuration/environment-variables).

- Use `apps/web/.env.local` in development and hosting environment settings in production. Set `NEXT_PUBLIC_SITE_URL` to the app origin (HTTPS in production), `NEXT_PUBLIC_SUPABASE_URL` to the project URL and `NEXT_PUBLIC_SUPABASE_PUBLIC_KEY` to the publishable key.
- Reserve `SUPABASE_SECRET_KEY` for privileged server jobs such as catalog imports. [Secret keys bypass row-level security](https://supabase.com/docs/guides/getting-started/api-keys). Keep them out of the browser, logs, version control and normal user requests.
- Replace `createLocalAccounts` inside [SessionProvider](../apps/web/lib/session.tsx) with [Supabase Auth for Next.js](https://supabase.com/docs/guides/auth/server-side/creating-a-client). Retire the demo profile picker. Verify identity on the server for every protected read and mutation. Use the caller's session and avoid shared caches for personalized responses. In live mode, surface auth errors and never fall back to demo access.

## 2. Store private preferences

Follow Makerkit's personal account convention by setting `account_id` to the Auth user ID. Agency affiliation is an editable preference. It grants no permissions and remains independent of agency follows.

- Store display name, optional home agency and onboarding state per account. Keep the verified email in Auth.
- Store one row per explicit follow with a unique `(account_id, entity_id)` pair. Seed the shared catalog with fixture IDs while testing. Save initial follows and onboarding completion in one transaction. Translate `toggle` to explicit add or remove requests so retries preserve intent.
- Apply [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) to profiles and follows. Restrict existing and proposed rows to the authenticated owner with `USING` and `WITH CHECK` as appropriate. Allow clients to read published catalog records only. Test anonymous access, cross-account reads, forged ownership changes, sign-out and deletion before enabling live accounts.

## 3. Connect the catalog and feed

Replace synchronous fixture reads in [CatalogRepository and FeedService](../apps/web/lib/catalog.ts) with paginated server queries. Handle loading and errors at the call sites. Preserve `Entity`, `Update` and `FeedItem.reasons`. Check Apex's `docs/API.md` and the deployed OpenAPI schema before importing.

| USA Goals kind | Apex source | Relationship |
| --- | --- | --- |
| `agency` | `/api/agencies` | Preserve parent agency when present |
| `strategy` | `/api/documents` | Whole strategic plan for an agency and period |
| `goal` | `/api/goals` | Plan or nested parent goal |
| `objective` | `/api/objectives` | Parent goal |
| `topic` | `/api/topics` | Normalized topic slug linked to goals across agencies |

Map each source, kind and opaque upstream ID to a durable catalog ID. Never match by title, goal number or fixture ID. Retain source links, page citations and original relationships, including missing or unusual parents. Keep retired targets visible to existing followers until a successor is confirmed.

Publish dated updates separately from entities. A refresh alone should never create an announcement. Match each update's agency, linked entities, ancestors and associated topics against explicit follows. Keep Explore's broader discovery rules separate. Return each update once with every matching reason, newest first with ID ascending for ties.

Test one objective update that matches both a followed agency and a followed topic. Removing one follow should leave the update and one reason. Removing the last match should remove it from For You and keep its subject discoverable in Explore.
