import { deepStrictEqual } from 'node:assert/strict';
import type { Client } from 'pg';
import { createCatalog, fixtureCatalog } from '../lib/catalog';
import { buildSeed } from './seed';
import { readCatalog } from './read';

// This parity check is for the known demo release, never a real Apex import.
export async function verifyDemo(client: Client) {
  const data = await readCatalog(client);
  const expected = buildSeed();
  const catalog = createCatalog(data);
  const entityIds = fixtureCatalog.entities.map((e) => e.id);
  deepStrictEqual(
    data.entities.map((e) => e.id),
    entityIds,
  );
  deepStrictEqual(catalog.updates, fixtureCatalog.updates);
  for (const row of expected.entities) {
    const e = catalog.byId(row.id)!;
    deepStrictEqual(
      [
        e.kind,
        e.title,
        e.short ?? null,
        e.summary,
        e.parentId ?? null,
        e.aliases,
        e.topicIds ?? [],
      ],
      [
        row.kind,
        row.title,
        row.short,
        row.summary,
        row.parent_id,
        row.aliases,
        fixtureCatalog.byId(row.id)?.topicIds ?? [],
      ],
    );
  }
  const { rows } = await client.query<{ update_id: string; entity_id: string }>(
    'SELECT update_id, entity_id FROM usagoals.sample_update_targets',
  );
  const edges = rows.map((e) => [e.update_id, e.entity_id]).sort();
  const matches = fixtureCatalog
    .feedFor(entityIds)
    .flatMap((u) => u.reasons.map((e) => [u.id, e.id]))
    .sort();
  deepStrictEqual(edges, matches);
  return {
    entities: data.entities.length,
    updates: data.updates.length,
    updateTargetPairs: edges.length,
  };
}
