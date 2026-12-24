# USA Goals Labs

The default application opens the Apex sign-in screen, verifies a .gov email and password through Supabase Auth and loads the original USA Goals Home. The catalog comes from Databricks Lakebase Postgres. The older [personalized feed prototype](docs/prototype.md) still runs separately with `pnpm dev:prototype` on port 3001.

## Try it on this Mac

1. Start Docker Desktop. Use Node 22.14 or newer and pnpm 10.33.0.
2. Run these commands in the workspace root.

   ```sh
   pnpm install --frozen-lockfile
   pnpm auth:start
   pnpm catalog verify
   pnpm dev
   ```

3. Open [USA Goals Labs](http://127.0.0.1:3000/login). Choose **Use dummy account** to sign in as the local team administrator in one click. You can leave both fields blank.
4. On Home, open **Team administrator** in the top banner to see the Performance Management team at the General Services Administration. This local demo account has the same read-only catalog access as a reader. It grants no membership management or database privileges.
5. Select **Explore** to browse plans and agencies. To end the session, choose **Sign out** inside the team menu or directly in the banner for a reader.

### Try a reader account

Use **Create an account** with a fictional address such as `reader@example.gov`. Choose **Send code**, then **Open test inbox**. Enter the newest six-digit code for that address from [Mailpit](http://127.0.0.1:54324) and choose a test password. If you previously signed in with an email code, use **Forgot password?** to set your first password.

Sign in with your email and password on later visits. **Remember me** keeps the session cookie for 30 days and renews it when the session refreshes. Leaving it unchecked uses a browser session cookie.

Local Supabase captures email on this machine. Anyone with access to the local inbox can see the codes. Use fictional accounts and test passwords only. Codes expire after ten minutes. This flow does not verify federal employment. Stop the application with Ctrl+C and the local auth services with `pnpm auth:stop`.

## Configuration

The existing checkout already has a published release. On another machine, [configure the Databricks CLI profile](docs/lakebase.md) and the Lakebase fields from [the environment example](apps/gateway/.env.example). The gateway also accepts the existing `apps/web/.env.local` connection settings. `pnpm auth:start` writes the local Auth URL and publishable key to `apps/gateway/.env.local` and checks that Docker exposes the development services only on loopback. All local environment files and downloads are ignored by Git.

`pnpm auth:start` also provisions `demo-admin@example.gov` on local Supabase and saves its generated password as `LOCAL_DEMO_PASSWORD` in the ignored gateway environment file. For an existing running stack, run `node supabase/start.mjs --demo-only` once. The shortcut is available only on loopback with local Supabase.

The server uses TLS and the CLI's short-lived credentials on new Postgres connections. Interactive requests use read-only connections. The current CLI principal can also publish, so use separate least-privilege credentials before offering shared access. The personal Lakebase workspace contains public catalog content only. Supabase stores the accounts and sessions.

For future hosted email delivery, configure a separate Supabase project, enable email confirmations, install the [signup hook](supabase/migrations/20261224000000_require_gov_email.sql) and select it under **Before User Created**. Use [the code template](supabase/templates/code.html) for both confirmation and magic-link messages. Configure [SMTP](https://supabase.com/docs/guides/auth/auth-smtp), set the server URL, publishable key and canonical HTTPS origin in the gateway environment and keep the local test inbox disabled. No hosted sign-in or cloud.gov deployment is configured here.

## How the application fits together

- [Apex UI](apps/apex) comes from the sibling project's development revision `45f92f39cf7a620501e7c340c95ff38195633c2e`. It keeps the original Vite build, CSS, Adobe Fonts kit, Mānuka font, artwork and React Router. Signup and password reset use email verification codes. Analyze and Mobilize remain inactive as in this revision.
- The [login illustration](apps/apex/src/assets/usa-map.png) is the original map from Apex revision `bd0c02175`, then named `map_territory_large_i02.png`. It matches the smaller `i01` artwork used on Home. Keeping it outside the artwork collection avoids adding a duplicate to the Home animation.
- [Next.js gateway](apps/gateway) checks the session before serving a protected page or data. The exact path `/api` displays the original reference to the public Apex API. Labs implements the [35 read operations used by the client](apps/gateway/db/contract.json), including PDF ranges, CSV exports, search excerpts, press matches and the reference schema. It has no operator or extraction write routes.
- The gateway keeps a compact search index for one immutable release in server memory. It reads the active release for each request. The browser gets paginated responses. Credentials, the source corpus and search index stay on the server.
- [Database design and publishing](docs/catalog.md) cover the initial inventory, new snapshots, source validation and rollback. Press lists sort by actual publication timestamp while retaining the displayed publisher date.
- The original Apex [license](apps/apex/LICENSE) applies to its code. Keep the existing font usage and licensing in mind before deploying to another origin. No private Adobe credentials are needed.

## Checks

| Command | What it checks |
| --- | --- |
| `pnpm verify` | Workspace lint, types, unit tests and production builds |
| `pnpm test:catalog` | Staged import, stable IDs, incomplete import rejection and rollback on temporary local Postgres |
| `pnpm test:api` | All 35 reads, using a local account on the running gateway and Mailpit |
| `pnpm test:e2e` | Desktop and mobile sign-in, team administrator context, sign-out, deep links, session loss and browsing |
| `pnpm test:e2e:prototype` | Earlier feed prototype |
| `pnpm start` | Serve a completed build on the local interface after stopping the dev server |

The database rehearsal requires `initdb` and `pg_ctl`. Browser tests use installed Chrome or Playwright Chromium. Rebuild the Apex frontend after changes to its source with `pnpm --filter apex-frontend build`. The production gateway runs from this workspace and needs the built frontend plus the matching local PDF cache.
