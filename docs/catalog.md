# Publishing the Labs catalog

The source for the interface is the shared Apex development revision. The source for the public corpus is the [public Apex API](https://apex.app.cloud.gov/api) plus independently verified official publisher pages. The development application requires sign-in. Its internal database and service bindings are never used by this importer.

## First shared release

The December 24, 2026 publication has 44 agencies, 48 documents, 26 accepted strategic plans and 47 verified PDFs. Agency strategy content includes 111 goals, 329 objectives, 1,509 plan elements and 589 measures. The President’s Management Agenda contributes eight additional goals and 30 objectives across three priorities. Explore's browse counts apply its original filters. For example, it counts 100 plan-root goals and 577 measures with resolvable document context.

The public Apex document endpoint and both inspected cloud.gov inventories had matching document IDs and content hashes. The public endpoint returned 404 for 16 PDFs. Fifteen Treasury budget justification files matched the registered hashes in the sibling checkout. The pending VA document 1632 has no matching public PDF available locally. Its registry entry remains available. A future import can publish a matching file without changing the document ID.

The publication has 755 public Apex articles plus 691 publisher-verified articles. Only the 755 came with Apex’s public review history. The 691 additional article IDs, URLs and full texts matched the dev inventory. Of the 755 original articles, all IDs, URLs and titles matched, while 75 article bodies differed. Labs retains the public API version for those 75. The 2,900 evidence links include 386 wins. One release can support several distinct plan elements under the same objective. Keep those records separate when computing counts. Future feeds can group them by article.

The development database had 17,943 releases when inspected. The available sibling audit manifest covered 10,738 supplemental candidates. Among those, 8,858 had unresolved review qualifications and 1,189 failed or could not complete independent verification. Another 6,450 development records were outside that manifest and the public API. No credentials, employee profiles, extraction jobs, quarantine tables or raw model responses are part of the import.

## Publishing workflow

Run from the workspace root with the CLI profile described in [the gateway setup](../README.md#3-reconnect-databricks). No cloud.gov login is needed. Downloading creates an ignored staging area in `apps/gateway/.catalog`. Only publishing and rollback change Lakebase.

1. Use `pnpm catalog download` for a first or interrupted download. It reuses previously fetched pages. For a new snapshot, `pnpm catalog refresh` archives the previous JSON cache and starts again. PDF files are shared by content hash.
2. To add more public releases, run the optional verifier below. Review the unresolved and paused lists locally.
3. Run `pnpm catalog stage` to validate the tree, review IDs, accepted document evidence, article links and counts. Missing files for accepted plans, mismatched content hashes, disconnected hierarchy nodes or inconsistent wins stop publication.
4. Run `pnpm test:catalog` for a rehearsal on a disposable, Unix-socket-only Postgres cluster. This exercise uses the staged catalog, leaves Lakebase untouched, repeats a release, attempts a broken release, checks stable identities and rolls a second release back and forward.
5. Run `pnpm catalog publish` to write a validated release to the configured Lakebase project. The importer serializes publications with a transaction-level lock, validates stored totals, and switches the live pointer on commit. It refuses decreasing inventories. Investigate legitimate retirements and review the migration before changing these guards.
6. Run `pnpm catalog verify` to read back the live counts and release hash. Use `pnpm test:api` with the local gateway running to verify all client operations. To reverse a switch, run `pnpm catalog rollback` and verify again. A second rollback swaps the two pointers back.

The importer does not delete releases. Keep the matching PDF files for every retained release. When [moving to a new Mac](../README.md#start-on-a-new-mac), restore the verified PDF cache from the transfer ZIP. A fresh `pnpm catalog download` can miss the 15 Treasury files recovered from the sibling checkout. Publishing also requires the separate staging data. For a shared deployment, serve those same hash-verified public files through a protected object-store adapter.

### Official publisher verification

This additional step requires the sibling Apex project with its Python environment, reviewed agency parsers and audit manifest from September 2026. The first batch used checkout `083840c2a`.

```sh
../apex/venv/bin/python -B apps/gateway/db/test_verify_publishers.py
../apex/venv/bin/python -B apps/gateway/db/verify-publishers.py --per-host 12 --seconds 120
```

The verifier fetches allowlisted original HTML, checks publisher, URL, title, publication date and full article body hash, and checkpoints successful rows to `publishers.json`. It retains the candidate ID for deep links. Hosts that reject requests, redirect or repeatedly fail verification are paused. Inspect `publishers-paused.json` and `publishers-unresolved.json` for omissions. The verifier never supplies a browser cookie or a cloud.gov token. Do not hand-edit the generated inputs.

## Schema and application boundary

The [eight-table schema](../apps/gateway/db/schema.sql) lives in `apex_catalog`, separate from the prototype’s `usagoals` sample schema.

| Tables | Responsibility |
| --- | --- |
| `releases`, `live` | Manifest, content digest, current release and rollback pointer |
| `targets`, `nodes`, `topic_links` | Stable UUIDs, typed revisions, legacy numeric IDs, hierarchy and goal-topic links |
| `resources` | Published read models for agency profiles, document reviews, themes, connections and other complex client responses |
| `articles`, `matches` | Publisher and date indexes, article content and the full set of evidence links |

The app binds each request to one release, so a publication cannot mix two versions in a single response. The current source keys retain UUIDs for unchanged upstream identities within a document edition. A new extraction ID or document hash creates a new target. Before enabling personal follows in Labs, add an explicit reviewed successor mapping for splits, merges and changed IDs. Matching titles alone cannot establish identity.

The API reference screen describes the public upstream API and retains its links. Labs implements the client reads only. Interactive queries use server-side Lakebase connections and local Auth sessions. Shared deployment will require a dedicated read identity, a publication identity, an approved identity environment and hosted email delivery.
