# USA Goals Labs

The default application opens the Apex sign-in screen, verifies a .gov email and password through Supabase Auth and loads the original USA Goals Home. The catalog comes from Databricks Lakebase Postgres. The older [personalized feed prototype](docs/prototype.md) still runs separately with `pnpm dev:prototype` on port 3001.

## Start on a new Mac

The live catalog stays in Databricks. Bring the project and its **47 public PDFs**. Create fresh local accounts and sign in to Databricks again. You do not need a cloud.gov login, a hosted Supabase project or a database password.

### 1. Restore the project

On the original Mac, use the latest `USA-Goals-Move-<commit>.zip` in Downloads. If you made more changes, [make a fresh ZIP](#before-leaving-the-old-mac). Transfer it privately. On the new Mac, put it in Downloads and double-click it once. Install Git first if needed, then run this in Terminal with an unused destination folder.

```sh
(
  set -e
  cd "$HOME/Downloads/USA-Goals-Move"
  shasum -a 256 -c SHA256SUMS
  mkdir -p "$HOME/Developer"
  git clone --origin transfer ./usagoals-labs.bundle "$HOME/Developer/usagoals-labs"
  mkdir -p "$HOME/Developer/usagoals-labs/apps/gateway/.catalog/pdf"
  cp pdf/*.pdf "$HOME/Developer/usagoals-labs/apps/gateway/.catalog/pdf/"
)
```

Stop if any checksum or command fails. The [Git bundle](https://git-scm.com/docs/git-bundle) contains the local branches and commit history. This checkout has no GitHub remote. The clone's `transfer` remote points to the local bundle and cannot receive pushes. Open `~/Developer/usagoals-labs/README.md` for working project links.

### 2. Install the tools

Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/), start it, and install [Node.js](https://nodejs.org/en/download) 22.14 or later. With Homebrew installed, run the following. You can also use the [Databricks CLI installer](https://docs.databricks.com/aws/en/dev-tools/cli/install). The project installs its own Supabase CLI.

```sh
cd "$HOME/Developer/usagoals-labs"
npm install --global pnpm@10.33.0
brew install databricks/tap/databricks
pnpm install --frozen-lockfile
```

### 3. Reconnect Databricks

Replace `YOUR-WORKSPACE` with your workspace subdomain from the Databricks browser address bar. Use the base URL without the page path or query. Complete [CLI sign-in](https://docs.databricks.com/aws/en/dev-tools/cli/reference/auth-commands) in your browser with the same account.

```sh
databricks auth login --host https://YOUR-WORKSPACE.cloud.databricks.com --profile usagoals
databricks postgres list-endpoints projects/usagoals/branches/production --profile usagoals
```

Confirm the endpoint ends in `/endpoints/primary`. From the project root, create a private local file from [the gateway example](apps/gateway/.env.example). The commands preserve an existing file.

```sh
(umask 077 && cp -n apps/gateway/.env.example apps/gateway/.env.local)
chmod 600 apps/gateway/.env.local
open -e apps/gateway/.env.local
```

In **Lakebase Postgres → usagoals → Connect**, select **production**, **primary**, **databricks_postgres** and leave pooling off. Fill just these two values in the file and save as plain text.

| Setting | Value |
| --- | --- |
| `LAKEBASE_HOST` | Direct database hostname beginning with `ep-` and ending in `.cloud.databricks.com`. Omit the protocol, role, port and path. |
| `LAKEBASE_USER` | Exact **Role** shown in Connect. For an email address use a literal `@`. |

Leave all other defaults in place. Keep tokens, passwords, full connection strings and service keys out of this step. Older checkouts can read the Lakebase fields from `apps/web/.env.local`. Use just the gateway file on a new Mac.

### 4. Start and check the app

From the project root with Docker running, use these commands on the first launch and on subsequent days.

```sh
pnpm auth:start
pnpm catalog verify
pnpm dev
```

- `auth:start` starts local Supabase and Mailpit and provisions the local dummy admin. It fills in the local Auth settings. If it fails, check Docker Desktop and ports 54321, 54322 and 54324. Avoid running a second copy of this stack.
- `catalog verify` reads the shared release. The initial release has **44 agencies, 48 documents and 47 PDFs**. The check reads database counts only. If authentication fails, repeat the CLI sign-in above. Skip database initialization, seeding, publishing and rollback when moving computers.
- Open [USA Goals](http://127.0.0.1:3000/login) and choose **Log in** with both fields empty to try the local sample account. It always opens USA Goals Home, even when you started from a saved plan or search. This demo has read-only catalog access and no membership management privileges.
- Open **Explore** and view a plan PDF. To sign out, return to **Home** from the Explore navigation menu and choose **Sign out** at the top right. For a fuller check, run `pnpm test:api` in another terminal from the project root while the server is running. It creates a fictional local reader and checks all 35 reads, including a PDF and signed-out access.

### Try a reader account

Use **Create an account** with a fictional address such as `reader@example.gov`. Choose **Send code**, then **Open test inbox**. Enter the newest six-digit code for that address from [Mailpit](http://127.0.0.1:54324) and choose a test password. If you previously signed in with an email code, use **Forgot password?** to set your first password.

On later visits, enter your email and password to return to the USA Goals page you requested. The [reader login](http://127.0.0.1:3000/login?reader=1) also disables the empty-form sample shortcut. **Remember me** keeps the session cookie for 30 days and renews it when the session refreshes. Leaving it unchecked uses a browser session cookie.

Local Supabase captures email on this machine. Anyone with access to the local inbox can see the codes. Use fictional accounts and test passwords only. Codes expire after ten minutes. This flow does not verify federal employment. Stop the application with Ctrl+C and the local auth services with `pnpm auth:stop`.

## Before leaving the old Mac

Keep the old checkout until you have opened a PDF and tested login on the new computer.

1. If the ZIP is out of date, review and commit your changes, review all local branches for sensitive content, then run `sh scripts/pack-mac.sh` at the repository root. The script creates a private ZIP in Downloads and refuses to replace an existing archive. Treat the ZIP as private source code. It includes Git history and author metadata. Checksums detect damage during transfer and do not encrypt the archive.
2. The ZIP contains committed branches, this guide and hash-checked PDFs. Keep the PDFs because 15 Treasury files required a local fallback. A new download alone can leave gaps. Keep any [publishing work](docs/catalog.md) you need separately. Staging files, publisher reviews and the sibling Apex project are outside the ZIP.
3. Leave behind local environment files, CLI profiles, tokens, cookies, Docker volumes and the test inbox. New local Supabase users and browser profiles start fresh. After verifying the switch, sign out of the app, stop the server with Ctrl+C and run `pnpm auth:stop`. Stopping services retains local data.
4. If retiring the Mac, run `~/.local/share/usagoals/bin/databricks auth logout --profile usagoals` on the original machine (or `databricks auth logout --profile usagoals` for a PATH install). Run `cf logout` if still signed into cloud.gov. Clear local browser site data and saved test passwords. Follow your organization's device return and erasure process.

## How credentials are handled

**Use fictional accounts and unique test passwords only.** This is a local development environment.

- Local [Supabase Auth hashes user passwords](https://supabase.com/docs/guides/auth/password-security). For one-click login, `pnpm auth:start` also keeps the randomly generated password for `demo-admin@example.gov` in **plain text** as `LOCAL_DEMO_PASSWORD` in `apps/gateway/.env.local`. The file is Git-ignored and owner-only (mode `600`). Processes running as your user can still read it. Keep it paired with this Mac's local Auth database. Setup preserves an existing account if the password is missing or stale.
- Local Auth, the database and Mailpit bind to loopback. Other processes and users on the same machine can reach the inbox. Avoid sharing terminal output from credential commands, environment files, inbox messages or browser sessions.
- The gateway requests [short-lived Lakebase credentials](https://docs.databricks.com/aws/en/dev-tools/cli/reference/postgres-commands) through your CLI login and verifies TLS. Interactive catalog queries use read-only connections. The current CLI account can also publish. Use a separate read-only database identity before offering shared access.
- The older feed prototype keeps fictional profiles and follows in browser storage, even after sign-out. It has a separate [setup guide](docs/prototype.md).

### Hosted sign-in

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
| `pnpm test:e2e` | Desktop and mobile sign-in, sample account Home, sign-out and retry, deep links, session loss and browsing |
| `pnpm test:e2e:prototype` | Earlier feed prototype |
| `pnpm start` | Serve a completed build on the local interface after stopping the dev server |

The database rehearsal requires `initdb` and `pg_ctl`. Browser tests use installed Chrome or Playwright Chromium. Rebuild the Apex frontend after changes to its source with `pnpm --filter apex-frontend build`. The production gateway runs from this workspace and needs the built frontend plus the matching local PDF cache.
