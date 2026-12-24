import type { Pool } from 'pg';
import { expect, it, vi } from 'vitest';
import { press } from './press';

function request(path: string, ...responses: object[][]) {
  const query = vi.fn(async (_sql: string, params: unknown[]) => {
    expect(params[0]).toBe('snapshot');
    return { rows: responses.shift() ?? [] };
  });
  const result = press(
    new URL('https://example.org/api/' + path),
    { query } as unknown as Pool,
    'snapshot',
  );
  return { query, result };
}

it('canonicalizes the Treasury source and gives objective filters priority over goals', async () => {
  const { query, result } = request(
    'press-releases?source=USDT&goal_id=7&objective_id=8&limit=10&offset=20',
    [{ total: 11, data: [] }],
  );
  expect(await result).toEqual({ total: 11, data: [], limit: 10, offset: 20 });
  expect(query.mock.calls[0][1]).toEqual(['snapshot', 'treas', null, 8, 10, 20]);
});

it('returns an existing article with scoped attempts in acquisition order', async () => {
  const matches = [
    { status: 'N/A', id: 15 },
    { status: 'Match', id: 7 },
  ];
  const row = { payload: { id: 21, title: 'Article', match_count: 15 }, matches };
  const { result, query } = request('press-releases/21?goal_id=2', [row]);
  expect(await result).toEqual({
    id: 21,
    title: 'Article',
    attempt_count: 2,
    match_count: 1,
    nonmatch_count: 1,
    matches,
  });
  expect(query.mock.calls[0][1]).toEqual(['snapshot', 21, 2, null]);
  expect(await request('press-releases/22').result).toBeUndefined();
});

it('excludes an article with both positive and negative attempts from the no-match count', async () => {
  const all = { wins: [{ id: 7 }, { id: 8 }], no_match_release_count: 8 };
  const { result } = request(
    'press-releases/wins?source=dol',
    [{ payload: all }],
    [
      { id: 7, article_id: 1, win: true },
      { id: 9, article_id: 1, win: false },
      { id: 10, article_id: 2, win: false },
      { id: 11, article_id: 2, win: false },
    ],
  );
  expect(await result).toEqual({ wins: [{ id: 7 }], no_match_release_count: 1 });
});

it('preserves the agency directory and adds publishers that have no verdicts', async () => {
  const summary = {
    plan_count: 3,
    goal_count: 31,
    objective_count: 160,
    agencies: [{ source_key: 'treas' }],
  };
  const { result } = request(
    'plans/summary',
    [{ payload: summary }],
    [
      { source: 'dol', total: 10, match_count: 4, goal_count: 1, objective_count: 2 },
      { source: 'epa', total: 4, match_count: 0, goal_count: 0, objective_count: 0 },
    ],
  );
  expect(await result).toMatchObject({
    plan_count: 3,
    goal_count: 31,
    objective_count: 160,
    agency_count: 3,
    match_count: 4,
    agencies: [
      { id: 1, source_key: 'dol', match_count: 4 },
      { id: 2, source_key: 'epa', match_count: 0 },
      { id: 3, source_key: 'treas', match_count: 0 },
    ],
  });
});

it('aggregates source-filtered matches through plan, goal and objective levels', async () => {
  const goals = [
    {
      id: 1,
      match_count: 18,
      objectives: [
        { id: 2, match_count: 10 },
        { id: 3, match_count: 8 },
      ],
    },
  ];
  const counts = [{ objective_id: 3, count: 4 }];
  expect(
    await request('plans?agency_source=dol', [{ payload: [{ goals }] }], counts).result,
  ).toEqual([
    {
      match_count: 4,
      goals: [
        {
          id: 1,
          match_count: 4,
          objectives: [
            { id: 2, match_count: 0 },
            { id: 3, match_count: 4 },
          ],
        },
      ],
    },
  ]);
  expect(
    await request('goals/1/objective-match-counts?agency_source=dol', goals, counts).result,
  ).toEqual({
    goal_id: 1,
    total_match_count: 4,
    objectives: [
      { objective_id: 2, match_count: 0 },
      { objective_id: 3, match_count: 4 },
    ],
  });
});

it('distinguishes a valid objective with no verdicts from an unknown objective', async () => {
  expect(await request('objectives/1/matches', [], [{}]).result).toEqual({
    objective_id: 1,
    total: 0,
    results: [],
    match_count: 0,
    nonmatch_count: 0,
  });
  expect(await request('objectives/2/matches').result).toBeUndefined();
  const { query, result } = request(
    'objectives/3/matches?include_nonmatches=true&agency_source=DOL',
    [{ status: 'match' }, { status: 'n/a' }],
  );
  expect(await result).toMatchObject({ total: 2, match_count: 1, nonmatch_count: 1 });
  expect(query.mock.calls[0][1]).toEqual(['snapshot', 3, 'dol', true]);
});

it('applies every impact filter before pagination', async () => {
  const good = {
    goal_id: 1,
    objective_id: 2,
    geographies: [{ id: 3 }],
    populations: [{ id: 4 }],
    press_release_id: 5,
  };
  const payload = [
    { ...good, populations: [] },
    { ...good, goal_id: 6 },
    { ...good, id: 7 },
    { ...good, id: 8 },
  ];
  const { result } = request(
    'win-impact?agency_id=10&population_id=4&geography_id=3&objective_id=2&press_release_id=5&limit=1&offset=1',
    [{ id: 1 }],
    [{ payload }],
  );
  expect(await result).toEqual([{ ...good, id: 8 }]);
});

it.each([
  'press-releases?limit=1001',
  'press-releases?offset=-1',
  'win-impact?agency_id=bad',
  'objectives/2/matches?include_nonmatches=maybe',
])('rejects invalid input before running SQL for %s', async (path) => {
  const { result, query } = request(path);
  await expect(result).rejects.toThrow(RangeError);
  expect(query).not.toHaveBeenCalled();
});

it('does not expose acquisition ledgers or unrecognized routes', async () => {
  const { query, result } = request('press-releases/acquisition/runs');
  expect(await result).toBeUndefined();
  expect(query).not.toHaveBeenCalled();
});
