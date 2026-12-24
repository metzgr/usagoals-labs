import type { Client } from 'pg';
import { describe, expect, it, vi } from 'vitest';

import { sampleEntities, sampleUpdates } from '../lib/fixtures';
import { buildSeed, seed } from './seed';

function testClient(safe: boolean) {
  const query = vi.fn(async (_sql: string, params?: string[]) => ({
    rows: [{ safe }],
    rowCount: params ? JSON.parse(params[0]).length : null,
  }));
  return { query, client: { query } as unknown as Client };
}

describe('sample catalog import', () => {
  it('retains stable IDs, parent links, aliases and presentation order', () => {
    const data = buildSeed();
    expect(data.entities).toHaveLength(sampleEntities.length);
    for (const [position, entity] of sampleEntities.entries()) {
      expect(data.entities[position]).toMatchObject({
        id: entity.id,
        aliases: entity.aliases ?? [],
        parent_id: entity.parentId ?? null,
        position,
      });
      expect(data.entityTopics.filter((edge) => edge.entity_id === entity.id)).toEqual(
        (entity.topicIds ?? []).map((topic_id, index) => ({
          entity_id: entity.id,
          topic_id,
          position: index,
        })),
      );
    }
  });

  it('preserves publication dates, attribution and every linked entity', () => {
    const data = buildSeed();
    expect(data.updates).toHaveLength(sampleUpdates.length);
    for (const update of sampleUpdates) {
      expect(data.updates.find((row) => row.id === update.id)).toMatchObject({
        agency_id: update.agencyId,
        published_on: update.date,
        update_type: update.type,
        source: update.source,
        source_url: update.sourceUrl ?? null,
      });
      expect(data.updateEntities.filter((edge) => edge.update_id === update.id)).toEqual(
        update.entityIds.map((entity_id, position) => ({
          update_id: update.id,
          entity_id,
          position,
        })),
      );
    }
  });

  it('only inserts missing public fixture rows and leaves transaction control to the caller', async () => {
    const { client, query } = testClient(true);
    const data = buildSeed();
    const counts = await seed(client);
    expect(counts).toEqual({
      entities: data.entities.length,
      entityTopics: data.entityTopics.length,
      updates: data.updates.length,
      updateEntities: data.updateEntities.length,
    });

    const calls = query.mock.calls;
    expect(calls[0][0]).toContain('LOCK TABLE');
    expect(calls[1][0]).toContain('NOT is_sample');
    expect(calls.map(([sql]) => sql).join(' ')).not.toMatch(
      /profiles|follows|\b(begin|commit|rollback|delete|truncate)\b/i,
    );
    const batches = calls.slice(2);
    expect(batches.map(([sql]) => sql.match(/INSERT INTO usagoals\.(\w+)/)?.[1])).toEqual([
      'entities',
      'entity_topics',
      'updates',
      'update_entities',
    ]);
    for (const [sql, params] of batches) {
      expect(sql).toMatch(/ON CONFLICT .* DO NOTHING/);
      expect(sql).toContain('$1::jsonb');
      expect(params).toHaveLength(1);
    }
  });

  it('stops before any write if the catalog contains non-sample rows', async () => {
    const { client, query } = testClient(false);
    await expect(seed(client)).rejects.toThrow('empty catalog');
    expect(query.mock.calls.some(([sql]) => /INSERT|UPDATE\s|DELETE/.test(sql))).toBe(false);
  });
});
