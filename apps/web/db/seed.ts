import type { Client } from 'pg';

import { sampleEntities, sampleUpdates } from '../lib/fixtures';

export function buildSeed() {
  return {
    entities: sampleEntities.map((entity, position) => ({
      id: entity.id,
      kind: entity.kind,
      title: entity.title,
      short: entity.short ?? null,
      aliases: entity.aliases ?? [],
      summary: entity.summary,
      parent_id: entity.parentId ?? null,
      source_url: entity.sourceUrl ?? null,
      position,
    })),
    entityTopics: sampleEntities.flatMap((entity) =>
      (entity.topicIds ?? []).map((topic_id, position) => ({
        entity_id: entity.id,
        topic_id,
        position,
      })),
    ),
    updates: sampleUpdates.map((update) => ({
      id: update.id,
      title: update.title,
      summary: update.summary,
      published_on: update.date,
      update_type: update.type,
      agency_id: update.agencyId,
      source: update.source,
      source_url: update.sourceUrl ?? null,
    })),
    updateEntities: sampleUpdates.flatMap((update) =>
      update.entityIds.map((entity_id, position) => ({
        update_id: update.id,
        entity_id,
        position,
      })),
    ),
  };
}

/** Insert missing samples in the caller's transaction. Existing rows stay intact. */
export async function seed(client: Client) {
  // Serialize the catalog check and all four inserts while allowing readers.
  await client.query(`
    LOCK TABLE usagoals.entities, usagoals.entity_topics, usagoals.updates,
               usagoals.update_entities IN SHARE ROW EXCLUSIVE MODE
  `);
  const { rows } = await client.query<{ safe: boolean }>(`
    SELECT NOT EXISTS (
      SELECT 1 FROM usagoals.entities WHERE NOT is_sample
      UNION ALL SELECT 1 FROM usagoals.entity_topics WHERE NOT is_sample
      UNION ALL SELECT 1 FROM usagoals.updates WHERE NOT is_sample
      UNION ALL SELECT 1 FROM usagoals.update_entities WHERE NOT is_sample
    ) AS safe
  `);
  if (rows[0]?.safe !== true) {
    throw new Error(
      'Sample import requires an empty catalog or a catalog containing only samples.',
    );
  }

  const data = buildSeed();
  async function insert(sql: string, records: unknown[]) {
    const result = await client.query(sql, [JSON.stringify(records)]);
    return result.rowCount ?? 0;
  }

  const entities = await insert(
    `INSERT INTO usagoals.entities
       (id, kind, title, short, aliases, summary, parent_id, source_url, position, is_sample)
     SELECT id, kind, title, short, aliases, summary, parent_id, source_url, position, true
     FROM jsonb_populate_recordset(NULL::usagoals.entities, $1::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    data.entities,
  );
  const entityTopics = await insert(
    `INSERT INTO usagoals.entity_topics (entity_id, topic_id, position, is_sample)
     SELECT entity_id, topic_id, position, true
     FROM jsonb_populate_recordset(NULL::usagoals.entity_topics, $1::jsonb)
     ON CONFLICT (entity_id, topic_id) DO NOTHING`,
    data.entityTopics,
  );
  const updates = await insert(
    `INSERT INTO usagoals.updates
       (id, title, summary, published_on, update_type, agency_id, source, source_url, is_sample)
     SELECT id, title, summary, published_on, update_type, agency_id, source, source_url, true
     FROM jsonb_populate_recordset(NULL::usagoals.updates, $1::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    data.updates,
  );
  const updateEntities = await insert(
    `INSERT INTO usagoals.update_entities (update_id, entity_id, position, is_sample)
     SELECT update_id, entity_id, position, true
     FROM jsonb_populate_recordset(NULL::usagoals.update_entities, $1::jsonb)
     ON CONFLICT (update_id, entity_id) DO NOTHING`,
    data.updateEntities,
  );
  return { entities, entityTopics, updates, updateEntities };
}
