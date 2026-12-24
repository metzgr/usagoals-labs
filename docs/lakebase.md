# Lakebase demo operations

> These instructions describe the synthetic feed prototype and the shared Lakebase CLI configuration. See the [current setup and release commands](../README.md).

The current local checkout uses the `usagoals` schema on the Lakebase project of the same name. Only the fictional catalog is shared. The public app reads a snapshot in the Next.js server layout on a fresh request. Force a browser reload to pick up a new snapshot. The six tables include two empty, protected placeholders for profiles and follows. The app never sends browser profiles, subscriptions or analytics to the database.

## Connect from another checkout

1. Install the [Databricks CLI](https://docs.databricks.com/aws/en/oltp/projects/cli). On the original Mac the verified CLI binary is at `~/.local/share/usagoals/bin/databricks`. The app checks there first, then uses `databricks` on PATH.
2. Use your workspace URL for browser sign-in. Run the same command again when the CLI session expires.

   ```sh
   databricks auth login --host https://YOUR-WORKSPACE.cloud.databricks.com --profile usagoals
   ```

3. Start with [the environment example](../apps/web/.env.example) in `apps/web/.env.local` if the local file does not exist. For this AWS setup use the direct database host from **Connect**, your role and the endpoint resource name. The database host differs from the workspace URL. Verify the resource name with `databricks postgres list-endpoints projects/usagoals/branches/production --profile usagoals`. Keep the file private and Git-ignored.
4. Run `pnpm db:check` to verify TLS, server version, read-only mode and schema presence. Run `pnpm db:verify` to compare the populated demo with its fixtures. Neither writes to Lakebase.
5. Set `USAGOALS_CATALOG=lakebase` for both build and runtime. Restart `pnpm dev` or rebuild with `pnpm build` before `pnpm start`. To work offline use `USAGOALS_CATALOG=fixtures`. A failed connection in Lakebase mode surfaces an error instead of substituting local data.

The local server uses the CLI's [short-lived Postgres credentials](https://docs.databricks.com/aws/en/dev-tools/cli/reference/postgres-commands) on new connections with TLS verification. Pool size is three connections per server process. The CLI session remains on this machine. To revoke the local login, switch back to fixtures and run `databricks auth logout --profile usagoals`. No password or database token is required in the application environment.

## Initialize a separate empty demo

Only use these commands on an intended demo project. The original project is already initialized.

| Command | Behavior |
| --- | --- |
| `pnpm db:test` | Exercises the schema and seed twice against a disposable local Postgres cluster on a private Unix socket. Requires local Postgres 18 tools. |
| `pnpm db:init` | Creates the [schema](../apps/web/db/schema.sql) in a transaction. Refuses an existing namespace. |
| `pnpm db:seed` | Adds missing sample rows, refuses mixed non-sample catalog data, and checks feed parity before commit. |
| `pnpm db:verify` | Verifies the snapshot and every sample reason pair against the local matcher. |

**Deployment boundary.** The browser sign-in is a developer credential. The read connection sets a read-only default, which is a safeguard. The underlying developer role still has write privileges. Use separate least-privilege identities for app reads, authenticated preferences and release writes before shared deployment. The Free Edition workspace has [usage and administrative limits](https://docs.databricks.com/aws/en/getting-started/free-edition-limitations). Keep real personal information and private source material out of this demo. See the [migration decision](apex-integration.md) for the production design.
