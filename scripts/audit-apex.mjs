// Static analysis only. This does not import Apex code, read .env, open a
// network connection or export individual records.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { deepStrictEqual } from 'node:assert/strict';

const repo = resolve(process.argv[2] || '../apex');
const read = (file) => JSON.parse(readFileSync(join(repo, file), 'utf8'));
const revision = '20260923_04';
const tables = read(
  'backend/schema_migrations/versions/postgres_' + revision + '_contract.json',
).tables;
const registry = read('data/database_table_registry.json').tables;
deepStrictEqual(
  Object.keys(tables).sort(),
  Object.keys(registry).sort(),
  'Check registry coverage before migration.',
);
const duplicateKeys = [],
  noLeadingIndex = [],
  publication = {};
let columns = 0,
  indexes = 0,
  foreignKeys = 0,
  textJson = 0;
for (const [name, t] of Object.entries(tables)) {
  const status = registry[name].publication_status;
  publication[status] = (publication[status] || 0) + 1;
  columns += t.columns.length;
  indexes += t.indexes.length;
  foreignKeys += t.foreign_keys.length;
  textJson += t.columns.filter((c) => c.type === 'TEXT' && c.name.endsWith('_json')).length;
  const pk = t.primary_key.constrained_columns;
  const normal = t.indexes.filter((i) => !i.dialect_options?.postgresql_where);
  for (const i of normal) {
    if (
      !i.unique &&
      JSON.stringify(i.column_names) === JSON.stringify(pk) &&
      !i.include_columns?.length
    )
      duplicateKeys.push(name + '.' + i.name);
  }
  const keys = [pk, ...normal.map((i) => i.column_names), ...t.unique.map((u) => u.column_names)];
  for (const fk of t.foreign_keys) {
    if (!keys.some((key) => fk.constrained_columns.every((col, index) => key[index] === col))) {
      noLeadingIndex.push(name + '.' + fk.constrained_columns.join(','));
    }
  }
}
const { tables: sample, contract } = read('backend/tests/fixtures/browser_corpus.json');
const accepted = sample.documents.filter(
  (d) => d.full_extraction_status === 'accepted' && d.full_extraction_completed_at,
);
const linked = new Set(sample.goals.map((g) => g.document_id));
const missing = accepted.filter((d) => !linked.has(d.id));
const counts = {
  commit: execFileSync('git', ['-C', repo, 'rev-parse', '--short=9', 'HEAD'], {
    encoding: 'utf8',
  }).trim(),
  revision,
  tables: Object.keys(tables).length,
  columns,
  foreignKeys,
  indexes,
  textJson,
  publication,
  secondaryIndexesRepeatingPkColumns: duplicateKeys.length,
  foreignKeysWithoutLeadingIndex: noLeadingIndex.length,
  browserFixtureOnly: {
    acceptedWithTimestamp: accepted.length,
    withoutGoalRows: missing.length,
    explicitlyMetadataOnly: missing.filter((d) => contract.metadata_document_ids.includes(d.id))
      .length,
    documentsWithSourceUrl: sample.documents.filter((d) => d.source_url).length,
    goals: sample.goals.length,
    goalsWithTags: sample.goals.filter((g) => g.tags).length,
    objectives: sample.objectives.length,
    planElements: sample.strategic_plan_elements.length,
  },
};
console.log(JSON.stringify(counts, null, 2));
if (process.argv.includes('--details'))
  console.log(JSON.stringify({ duplicateKeys, noLeadingIndex }, null, 2));
