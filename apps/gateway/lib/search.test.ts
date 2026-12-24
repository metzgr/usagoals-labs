import { describe, expect, it } from 'vitest';

import { search, type SearchData } from './search';

const data: SearchData = {
  agencies: [
    { id: 1, name: 'Alpha', abbreviation: 'A', agency_code: 'a', is_cfo_act_agency: true },
  ],
  documents: [
    { id: 10, title: 'Alpha Plan', agency_id: 1, document_type: 'strategic_plan' },
    { id: 11, title: 'Access report', agency_id: 1, document_type: 'performance_report' },
  ],
  goals: [
    { id: 1, document_id: 10, title: 'Access', number: '1', goal_kind: 'strategic_goal' },
    {
      id: 2,
      document_id: 10,
      title: 'Priority',
      parent_objective_id: 1,
      goal_kind: 'agency_priority_goal',
      measures: [{ id: 2 }],
    },
  ],
  objectives: [
    {
      id: 1,
      title: 'Access benefits',
      number: '1.1',
      goal_id: 1,
      description: 'Review veterans’ applications',
      description_source_page: 12,
    },
  ],
  measures: [
    { id: 1, name: 'Count', objective_id: 1, goal_id: 1 },
    { id: 2, name: 'Priority metric', objective_id: 1, goal_id: 2 },
  ],
  elements: [
    {
      id: 10,
      document_id: 10,
      element_type: 'learning_agenda_question',
      title: 'How can we improve?',
    },
    {
      id: 11,
      document_id: 10,
      element_type: 'sub_objective',
      objective_id: 1,
      text_value: 'Expand outreach',
    },
  ],
};

function run(path: string, dataset: SearchData = data) {
  return search(new URL('/api/search' + path, 'https://example.test'), dataset);
}

describe('Apex public search', () => {
  it('browses strategic plans and root goals only, preserving kind counts before filtering', () => {
    expect(run('/catalog?group_kind=question')).toMatchObject({
      total_groups: 1,
      counts: { plans: 1, goals: 1, objectives: 1, measures: 2, questions: 1, excerpts: 0 },
      agencies: [{ element_count: 1, question_count: 1 }],
      groups: [{ id: 10, profile_href: '/extraction/10#element-10', entity_type: 'plan_element' }],
    });
    expect(run('/catalog?agency_id=2')).toMatchObject({ groups: [], agencies: [] });
  });
  it('filters A-11 goals by agency eligibility and direct measure ownership', () => {
    expect(run('/catalog?a11_term=strategic_goal&group_kind=measure')).toMatchObject({
      groups: [{ id: 1 }],
    });
    expect(run('/catalog?a11_term=agency_priority_goal')).toMatchObject({
      counts: { goals: 0, measures: 1, questions: 1 },
      groups: [{ kind: 'plan' }, { kind: 'measure', id: 2 }, { kind: 'question' }],
    });
    expect(
      run('/catalog?a11_term=strategic_goal', {
        ...data,
        agencies: [{ id: 1, is_cfo_act_agency: false }],
      }),
    ).toMatchObject({ groups: [] });
    expect(run('?q=priority&node_type=measure')).toMatchObject({
      results: [{ goal_id: 2, objective_id: null, profile_href: '/extraction/10#indicator-2' }],
    });
  });
  it('ranks exact title matches over prefixes and retains citation pages and strategy links', () => {
    expect(run('?q=%20ACCESS%20&limit=1')).toMatchObject({
      query: 'ACCESS',
      total: 2,
      results: [{ type: 'goal', title: 'Access' }],
    });
    expect(run("?q=veterans'+applications")).toMatchObject({
      results: [{ matched_field: 'description', source_page: 12 }],
    });
    expect(run('?q=outreach')).toMatchObject({
      results: [{ profile_href: '/extraction/10#strategy-11' }],
    });
  });
  it('deduplicates identical highlights and treats SQL wildcard characters literally', () => {
    const highlighted = {
      ...data,
      objectives: [1, 2].map((id) => ({
        id,
        goal_id: 1,
        description_source_page: 42,
        description_source_highlight_text: 'A 95% on-time response rate',
      })),
    };
    expect(run('?q=95%25', highlighted)).toMatchObject({
      total: 1,
      results: [{ id: 1, source_page: 42, matched_field: 'description_source_highlight_text' }],
    });
    expect(run('?q=95_', highlighted)).toMatchObject({ total: 0 });
  });

  it('finds cross-agency priority goals even when the agency is outside the CFO Act', () => {
    const crossAgency = {
      ...data,
      agencies: [{ id: 1, is_cfo_act_agency: false }],
      goals: [
        {
          id: 3,
          document_id: 10,
          title: 'Shared services',
          goal_kind: 'cross_agency_priority_goal',
        },
      ],
    };
    expect(
      run('/catalog?a11_term=cross_agency_priority_goal&group_kind=goal', crossAgency),
    ).toMatchObject({
      groups: [{ id: 3, title: 'Shared services' }],
    });
  });

  it('paginates excerpts and promotes matches to their associated indicators', () => {
    expect(run('/catalog?q=Access&group_kind=measure&excerpt_limit=1')).toMatchObject({
      total_groups: 1,
      total_excerpts: 2,
      groups: [{ id: 1, has_more: true, excerpt_count: 2, excerpts: [{ type: 'goal' }] }],
    });
    expect(run('/catalog/measure/1/excerpts?q=Access&offset=1&limit=1')).toMatchObject({
      total: 2,
      results: [{ type: 'objective', profile_href: '/extraction/10#objective-1' }],
    });
    expect(() => run('/catalog/measure/2/excerpts?q=Access')).toThrowError(
      expect.objectContaining({ status: 404 }),
    );
  });
  it('yields stable balanced pages when several plans qualify', () => {
    const plans = {
      ...data,
      documents: [
        ...data.documents,
        {
          id: 12,
          agency_id: 1,
          title: 'National Drug Control Strategy',
          document_type: 'strategic_plan',
        },
      ],
    };
    const full = run('/catalog?order=balanced', plans) as { groups: unknown[] };
    expect(full.groups[0]).toMatchObject({ kind: 'plan', id: 12 });
    expect(run('/catalog?order=balanced&group_offset=1&group_limit=2', plans)).toMatchObject({
      groups: full.groups.slice(1, 3),
    });
  });
  it.each([
    '?q=x',
    '?q=access&node_type=question',
    '/catalog?group_limit=101',
    '/catalog?order=random',
    '/catalog?group_offset=-1',
    '/catalog?topline_goals_only=1&q=access',
    '/catalog/goal/1/excerpts?q=access&entity_type=document',
  ])('rejects invalid search %s', (path) => {
    expect(() => run(path)).toThrow(RangeError);
  });
});
