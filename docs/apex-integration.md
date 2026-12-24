# USA Goals and Apex — migration decision

> This is the original migration proposal and static audit. Labs now publishes approved public data into a separate Lakebase schema. See the [current setup and release commands](../README.md).

**Recommendation.** Publish a small, versioned catalog into Lakebase. Keep Apex responsible for extracting and approving evidence. Give USA Goals ownership of what a person follows, and keep that identity stable as Apex republishes its findings. Start with a full, verified catalog for each release. The last documented shared publication had only 26 accepted plans.

**Current boundary.** The connected demo has six tables and one computed view in `usagoals`. It serves synthetic content. Profiles and follows remain local. No real Apex import, employee sign-in, data warehouse or live analytics pipeline is enabled. The following design covers the migration beyond this demo.

## Audit evidence

Reviewed the sibling Apex checkout at `083840c2a`, revision `20260923_04`. Paths below refer to that checkout. The [audit script](../scripts/audit-apex.mjs) reads the declared schema, registry and a test fixture. Run `node scripts/audit-apex.mjs ../apex --details` to reproduce the counts. This is structural analysis. Physical bloat, index usage, latency and the current shared inventory require a live source assessment.

| Finding | Consequence and decision |
| --- | --- |
| 54 contracted tables, 820 columns, 118 foreign keys and 176 secondary index entries. The registry marks 12 internal, 4 pending review, 2 legacy, 16 API sources and 20 backing API views. | A restore would mix review state, quarantine and product content. Even an API source designation requires field and row review. Export only the published fields needed by the product. |
| 52 secondary indexes repeat primary key columns. 56 foreign keys have no leading index, including goals by document and objectives by goal. | Repeated writes and potential scan costs merit investigation. Use query plans and usage statistics before altering Apex. In Lakebase, index parent navigation, reverse topic membership, update targets and chronological pages. |
| 70 columns named `*_json` use TEXT. The documents table alone has 43 columns. | Retain source receipts in approved evidence storage. Promote identifiers, dates, lineage, citations and filterable attributes to typed columns. Parse optional source metadata at import and retain a checksum for audit. |
| The historical cutover retained 2,122 quarantined records and 620 duplicate match groups. The unique key called `uq_press_release_objective` actually covers release and nullable plan element. | A match row is evidence connecting an event to a priority. Canonicalize one event per release and deduplicate its target links. Preserve distinct curations and their lineage for review. |
| The browser fixture has 25 accepted and timestamped documents. 19 are deliberately metadata-only. Only 9 of its 29 goals have tags. | This is useful for testing sparse data. Importing it would create an incomplete catalog. The repository explicitly identifies it as a test fixture. Missing tags mean unclassified. |

**Evidence in Apex.** See `backend/schema_migrations/versions/postgres_20260923_04_contract.json`, `data/database_table_registry.json`, `docs/POSTGRES_CUTOVER_VERIFICATION.md:9–31`, `docs/TECH_DEBT.md:248–255`, `backend/database.py:2887–2946` and `backend/tests/browser_fixture.py:1–5`. The 2026-09-24 report in `docs/SHARED_DEVELOPMENT_DATA.md:79–105` counted 48 documents and 37,348 rows across 55 physical tables including the migration ledger. These are dated baselines.

## Keep the protections that matter

- **Separate ownership.** Apex validates its exact PostgreSQL contract and rejects unexpected row policies in its schema (`backend/services/postgres_contract.py:70–115,148–161`). Its registered PDF hash, accepted bundle and human review are valuable. Leave those controls intact. Keep acquisition jobs, prompts, file paths, private PDFs, rejected rows and raw match rationale out of the app database.
- **Separate access.** The personal Free Edition environment is for a fictional prototype. For real records, establish an approved destination and a release owner. Use a dedicated writer for staged releases, a read-only catalog role for Next.js and a restricted service for private preferences with a verified identity and owner policies. Never derive authorization from agency selection. Keep public catalog caches separate from personal feed responses.
- **Separate product truth.** A plan defines intent, a press release announces activity, a measured result comes from a cited observation. Never turn extraction, model scoring or import time into a public milestone. Treat budget and AI connections as evidence of relationships. Label them by relationship type and confidence.

## Proposed release path

```mermaid
flowchart LR
  A[Apex review and acceptance] --> B[Signed-off release manifest and allowlisted export]
  B --> C[Validate in staging and compare with active release]
  C --> D[Lakebase versioned public catalog]
  D --> E[Explore and entity detail]
  D --> F[Update to target index]
  G[Private explicit follows] --> H[Server feed query]
  F --> H
  H --> I[For You with matching reasons]
```

**1. Pin the source.** Use one consistent read-only snapshot of the approved release. Bind its manifest to source environment, database revision, approved plan IDs, document hashes, acceptance runs, extraction versions, bundle checksums and expected row counts. Resolve accepted bundles through Apex's verified evidence manifest. Export the agency directory, publication URLs, topic curation and separately approved announcements from the same release. Keep confidential evidence in its source system. A whole recovery dump belongs in an isolated recovery environment.

Where only the API is available, page agencies and documents, then fetch extraction profiles and plan elements for each selected document. Cross-check the manifest before and after capture. A changed run, page failure, missing receipt or count mismatch blocks publication. Use `/api/semantic/changes` as a hint to refresh. Its strict timestamp boundary and separately truncated result sets can skip records sharing a timestamp. A complete reconciliation detects deletions and curation changes. See `docs/API.md:576–590`, `docs/CORPUS_EVIDENCE_ARCHIVES.md:58–75` and `backend/routers/semantic.py:1185–1246`.

**2. Apply explicit gates.** Require an approved strategic document with accepted full extraction, completion time, QA pass, valid PDF hash, nonempty run and a matching verified bundle. Route historical exceptions for explicit review. Preserve human, pattern and model lineage. Treat PMA as a separately governed context. Reuse the checks described in `backend/services/full_extraction_status.py:23–34`, `publication_policy.py:19–41`, `strategy_connections.py:79–87` and `full_extraction_campaign.py:7255–7289`. An operational “completed” flag or matched verdict alone is insufficient.

**3. Preserve subscription identity across re-extraction.** Introduce three distinct keys when moving beyond demo data.

| Key | Meaning |
| --- | --- |
| Target UUID | Permanent USA Goals identity. Explicit follows point here. Preserve the record after retirement. |
| Source mapping | Bind origin, source type, upstream ID and document edition to a target over a release range. Keep a unique active mapping. |
| Revision | One release's content for a target, with source hash, review lineage, page, heading, evidence reference and content checksum. |

Apex can delete and recreate extracted rows (`backend/services/extractor.py:11202–11221,13069–13098`). If “Objective 1.1” returns with a new row ID, compare its document, ancestry, exact source anchors and text. Reuse a prior target only for a verified unambiguous match. Route conflicts, splits and merges for review. Retain the old follow and display successor choices. Never transfer it just because two titles match. A new fiscal edition is a distinct strategy by default. A corrected excerpt on the existing plan can be a new revision without producing an update.

**4. Project the hierarchy faithfully.** Retain the complete graph during validation. Apex allows goals under other goals, objectives or plan elements (`backend/services/plan_bundles.py:1028–1094`). Reject cycles, missing parents, cross-document ancestry and unexpected kinds. In the public navigation, walk through non-followable elements to the nearest followable ancestor. Keep the skipped path as evidence. Distinguish the owning agency from an agency merely mentioned. Normalize approved topic slugs, resolve aliases and materialize goal-topic links. Quarantine conflicting topic definitions. Never key a follow by display label. Treat summaries as optional and link to a verified PDF page when permitted.

**5. Compute shared feed matches once.** Store approved announcements by source and release identity. Group repeated objective verdicts by announcement, preserve each unique accepted target and use the actual publication date. For every update, expand its direct targets through owning ancestors and topics. Store unique `(release_id, target_id, update_id)` pairs, indexed by target and date. For You joins only the viewer's follows to those pairs, groups by update and returns the complete set of explicit reasons. The same data powers “why am I seeing this?” and unfollow previews. A follow change requires a single preference write. There is no per-employee copy of every update.

The [demo view](../apps/web/db/schema.sql) implements this expansion over fictional rows. [Verification](../apps/web/db/verify.ts) checks all 473 update-target pairs against the TypeScript matcher. Keep the computed view while it is fast. Materialize per release when measurements justify it. Replace full browser snapshots with paginated server queries before real scale. Use a cursor bound to release, publication timestamp and update ID.

**6. Publish atomically.** Store immutable release rows and a single active-release pointer. Build the next release beside the active one. Compare manifests, row counts by agency, content hashes, new and retired targets, broken links and changed follow coverage. Require explicit approval for unexplained losses. Switch the pointer in one transaction. Keep the previous release for rollback and leave personal follows untouched. Filter rollbacks by the same visibility rules. Keep an audit trail of approvals, mappings, rejected rows and publication times outside public queries.

## First migration pilot

1. **Choose three verified plans.** Use SSA 1651 to test the three human goals, three pattern-derived priority goals and seven human objectives documented in `docs/OPTIMIZE_POSTGRES_INTEGRATION.md:26–30`. Use FTC 1603 to exercise historical evidence handling and NEA 1618 for cross-agency topic discovery. Reconfirm IDs and receipts against the selected source.
2. **Rehearse without exposing data.** Compare every selected heading, parent, source page and owner against the approved plan. Repeat the import and require zero additional targets, announcements or feed items. Re-extract with new row IDs and prove existing follows survive. Verify that a corrected source page produces no announcement.
3. **Test failure paths.** A truncated export, hash mismatch, ambiguous successor, cross-document link or missing current evidence must prevent a switch. One release matched to three objectives must yield one card. Removing an agency follow must preserve a separately followed objective. Demonstrate rollback with unchanged preferences and deny cross-account reads.
4. **Expand on evidence.** Reconcile the complete current approved inventory. Start with scheduled release imports and on-demand Postgres queries. Add Delta tables for longitudinal metrics and replay only when multiple releases or analysis demand them. No streaming infrastructure or separate graph database is needed for this pilot.

**Inputs needed before live migration.** A current verified publication manifest, a read-only approved export or API scope, and a destination authorized for those records. No employee credentials or source database passwords belong in chat.
