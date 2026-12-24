import type { Client, Pool } from 'pg';
import type { Entity, Update } from '../lib/catalog';

// One statement gives both sets the same point-in-time view. Only the explicitly
// marked public demo records can cross the server/client boundary.
export async function readCatalog(db: Client | Pool) {
  const { rows } = await db.query<{ entities: Entity[]; updates: Update[] }>(`
    SELECT
     (SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id',e.id,'kind',e.kind,'title',e.title,'short',e.short,
        'aliases',e.aliases,'summary',e.summary,'parentId',e.parent_id,
        'topicIds', (SELECT jsonb_agg(t.topic_id ORDER BY t.position,t.topic_id)
            FROM usagoals.entity_topics t WHERE t.entity_id=e.id AND t.is_sample)
      )) ORDER BY e.position,e.id)
      FROM usagoals.entities e WHERE e.is_sample) AS entities,
     (SELECT jsonb_agg(jsonb_build_object(
        'id',u.id,'type',u.update_type,'title',u.title,'summary',u.summary,
        'date',to_char(u.published_on,'YYYY-MM-DD'),'agencyId',u.agency_id,'source',u.source,
        'entityIds', ARRAY(SELECT t.entity_id FROM usagoals.update_entities t
                            WHERE t.update_id=u.id AND t.is_sample ORDER BY t.position)
      ) ORDER BY u.published_on DESC,u.id)
      FROM usagoals.updates u WHERE u.is_sample) AS updates
 `);
  const data = rows[0];
  if (!data?.entities?.length || !data.updates?.length)
    throw new Error('Lakebase sample catalog is empty.');
  const index = new Map(data.entities.map((e) => [e.id, e.kind]));
  if (
    data.entities.some(
      (e) =>
        (e.parentId && !index.has(e.parentId)) || e.topicIds?.some((t) => index.get(t) !== 'topic'),
    ) ||
    data.updates.some(
      (u) => index.get(u.agencyId) !== 'agency' || u.entityIds.some((id) => !index.has(id)),
    )
  ) {
    throw new Error('The sample catalog contains unresolved references.');
  }
  return data;
}
