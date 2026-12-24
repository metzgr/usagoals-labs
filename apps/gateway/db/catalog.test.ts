import { describe, it, expect } from 'vitest';
import { validateTree, published, type Node } from './catalog';
import { connections } from '../lib/connections';

function node(id: number, parent_id: number | null, document_id = 1): Node {
  return {
    id,
    kind: 'goals',
    source_key: 'goals/' + id,
    parent_kind: parent_id ? 'goals' : null,
    parent_id,
    document_id,
    agency_id: null,
    position: id,
    payload: {},
  };
}

describe('catalog publication', () => {
  it('detects cycles, orphaned and cross-document elements before publishing', () => {
    expect(() => validateTree([node(1, null), node(2, 1)])).not.toThrow();
    expect(() => validateTree([node(1, 2), node(2, 1)])).toThrow(/Cyclic/);
    expect(() => validateTree([node(1, 2)])).toThrow(/Missing/);
    expect(() => validateTree([node(1, null), node(2, 1, 2)])).toThrow(/Cross-document/);
    expect(() => validateTree([node(1, null), node(1, null)])).toThrow(/Duplicate/);
  });
  it('removes nested operational fields while preserving public source text', () => {
    expect(
      published({
        file_path: 'internal-path',
        ingestion_notes: 'internal',
        reviewer_outputs: ['hidden'],
        objectives: [{ source_text: 'evidence', raw_response: 'model', airtable_id: 'internal' }],
      }),
    ).toEqual({ file_path: 'published', objectives: [{ source_text: 'evidence' }] });
  });
  it('filters CSV sources and protects spreadsheet formulas', async () => {
    const item = {
      connection_key: 'ai:1',
      anchor_goal: { title: '=1+2' },
      anchor_objective: {},
      source_type: 'ai',
      source: {},
      target: { title: 'A, B' },
    };
    const body = {
      document_id: 1,
      connections: [item, { ...item, source_type: 'other' }],
      runs: [{ id: 3, source_type: 'ai' }],
    };
    const result = connections(
      new URL('https://example.test/documents/1/connections.csv?source_type=ai'),
      body,
      [{ connection_key: 'ai:1', analysis: [' "text"'], opportunities: [], run_id: 3 }],
    ) as Response;
    const csv = await result.text();
    expect(csv).toContain("'=1+2");
    expect(csv).toContain('"A, B"');
    expect(csv).not.toContain('other');
    expect(csv.trimEnd().split('\r\n')).toHaveLength(2);
  });
});
