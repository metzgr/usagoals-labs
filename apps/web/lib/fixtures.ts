import type { Entity, Update } from './catalog';

// These are fictional examples. Keys are explicit, independent of display copy
// and dates, and never derived from the position of a row in the catalog.
export const sampleEntities: Entity[] = [];
export const sampleUpdates: Update[] = [];

function topic(key: string, title: string, summary: string) {
  sampleEntities.push({ id: 'topic-' + key, kind: 'topic', title, summary });
}

topic(
  'technology',
  'Technology & AI',
  'How agencies use digital tools, data and artificial intelligence.',
);
topic('workforce', 'Federal workforce', 'Hiring, training and career paths in public service.');
topic(
  'service-delivery',
  'Customer experience',
  'Simpler forms, accessible websites and better service in person.',
);
topic('cybersecurity', 'Cybersecurity', 'Protecting federal data, networks and public accounts.');
topic(
  'stewardship',
  'Financial stewardship',
  'How agencies manage contracts, grants and taxpayer dollars.',
);
topic('health', 'Public health', 'Access to care, prevention and community health.');
topic(
  'infrastructure',
  'Infrastructure',
  'Transportation, public buildings, broadband and utilities.',
);
topic(
  'security',
  'National security',
  'Preparedness, emergency response and critical supply chains.',
);
topic(
  'efficiency',
  'Government efficiency',
  'Shared services, faster reviews and fewer duplicate steps.',
);
topic('education', 'Education', 'Learning opportunities from early education to adult training.');
topic('environment', 'Environment', 'Clean air, water, energy and conservation of public lands.');
topic(
  'veterans',
  'Veterans',
  'Health care, benefits and civilian careers for former service members.',
);

function agency(
  short: string,
  title: string,
  summary: string,
  aliases: string[],
  topics: string[] = [],
) {
  sampleEntities.push({
    id: 'agency-' + short.toLowerCase(),
    kind: 'agency',
    title,
    short,
    summary,
    aliases,
    topicIds: topics.map((id) => 'topic-' + id),
  });
}

agency(
  'GSA',
  'General Services Administration',
  'Shared technology, purchasing and workplaces for federal agencies.',
  ['18F', 'TTS', 'FAS', 'PBS'],
);
agency(
  'OPM',
  'Office of Personnel Management',
  'Federal hiring, employee development and retirement services.',
  ['USAJOBS', 'Federal HR'],
);
agency(
  'VA',
  'Department of Veterans Affairs',
  'Health care and benefits for veterans and their families.',
  ['VHA', 'VBA', 'Veterans Administration'],
);
agency(
  'HHS',
  'Department of Health and Human Services',
  'Health programs, research and support for families.',
  ['CDC', 'FDA', 'CMS', 'NIH', 'HRSA'],
);
agency('DOT', 'Department of Transportation', 'Safe travel and reliable freight networks.', [
  'FAA',
  'FHWA',
  'USDOT',
]);
agency('DOJ', 'Department of Justice', 'Public safety, civil rights and access to justice.', [
  'FBI',
  'DEA',
  'ATF',
]);
agency(
  'DHS',
  'Department of Homeland Security',
  'Disaster response, border operations and infrastructure protection.',
  ['FEMA', 'CISA', 'TSA', 'CBP', 'USCIS'],
);
agency(
  'EPA',
  'Environmental Protection Agency',
  'Clean air, safe drinking water and environmental monitoring.',
  ['US EPA'],
);
agency(
  'TREAS',
  'Department of the Treasury',
  'Fiscal policy, public finances and federal payments.',
  ['Treasury', 'IRS', 'USDT', 'FinCEN'],
);
agency(
  'ED',
  'Department of Education',
  'Educational access, student aid and support for schools.',
  ['USDE', 'EDU', 'Federal Student Aid'],
);
agency(
  'DOE',
  'Department of Energy',
  'Energy research, grid reliability and national laboratories.',
  ['Energy Department', 'NNSA'],
);
agency(
  'USDA',
  'Department of Agriculture',
  'Farm programs, rural development and nutrition assistance.',
  ['Agriculture Department', 'Forest Service', 'USFS'],
);
agency('DOL', 'Department of Labor', 'Job training, workplace standards and worker safety.', [
  'OSHA',
  'BLS',
  'Labor Department',
]);
agency('DOC', 'Department of Commerce', 'Economic data, business development and innovation.', [
  'NOAA',
  'NIST',
  'Census Bureau',
  'USPTO',
]);
agency(
  'EOP',
  'Executive Office of the President',
  'Government-wide priorities and coordination across agencies.',
  ['White House', 'OMB', 'OSTP'],
);
agency(
  'NASA',
  'National Aeronautics and Space Administration',
  'Space exploration and research on Earth systems.',
  ['Space agency'],
  ['technology', 'education'],
);
agency(
  'SSA',
  'Social Security Administration',
  'Retirement, disability and survivor benefits.',
  ['Social Security'],
  ['service-delivery'],
);
agency(
  'USAID',
  'Agency for International Development',
  'International development and humanitarian assistance.',
  ['US AID'],
  ['health'],
);
agency(
  'STATE',
  'Department of State',
  'Diplomacy, consular services and international cooperation.',
  ['DOS', 'State Department'],
  ['service-delivery'],
);
agency(
  'DOI',
  'Department of the Interior',
  'Public lands, natural resources and tribal relations.',
  ['NPS', 'USGS', 'BLM'],
  ['environment'],
);
agency(
  'SBA',
  'Small Business Administration',
  'Capital and contracting opportunities for small businesses.',
  ['US SBA'],
  ['stewardship'],
);
agency(
  'HUD',
  'Department of Housing and Urban Development',
  'Housing assistance and community development.',
  ['FHA'],
  ['infrastructure'],
);
agency(
  'DOD',
  'Department of Defense',
  'Military readiness and support for service members.',
  ['DoW', 'Department of War', 'Pentagon', 'Army', 'Navy', 'Air Force'],
  ['security', 'workforce'],
);
agency(
  'NSF',
  'National Science Foundation',
  'Basic research and science education.',
  ['US NSF'],
  ['education', 'technology'],
);
agency(
  'NRC',
  'Nuclear Regulatory Commission',
  'Oversight of civilian nuclear facilities and materials.',
  ['USNRC'],
  ['security'],
);
agency(
  'FTC',
  'Federal Trade Commission',
  'Consumer protection and fair competition.',
  ['Consumer Sentinel'],
  ['cybersecurity'],
);
agency(
  'SEC',
  'Securities and Exchange Commission',
  'Investor protection and oversight of capital markets.',
  ['EDGAR'],
  ['stewardship'],
);
agency(
  'ARC',
  'Appalachian Regional Commission',
  'Infrastructure and economic development in Appalachia.',
  ['Appalachia'],
  ['infrastructure'],
);
agency(
  'CSOSA',
  'Court Services and Offender Supervision Agency',
  'Community supervision and reentry services in Washington, DC.',
  ['DC Court Services'],
  ['education'],
);
agency(
  'FEC',
  'Federal Election Commission',
  'Campaign finance disclosures and compliance.',
  ['Campaign finance'],
  ['stewardship'],
);
agency(
  'OSHRC',
  'Occupational Safety and Health Review Commission',
  'Independent review of workplace safety disputes.',
  ['OSHA Review Commission'],
  ['efficiency'],
);
agency(
  'SSS',
  'Selective Service System',
  'Registration and mobilization readiness.',
  ['Selective Service'],
  ['service-delivery'],
);
agency(
  'NLRB',
  'National Labor Relations Board',
  'Labor relations and representation elections.',
  ['Labor Board'],
  ['efficiency'],
);
agency(
  'USITC',
  'International Trade Commission',
  'Trade data and independent economic analysis.',
  ['ITC'],
  ['technology'],
);
agency(
  'OSC',
  'Office of Special Counsel',
  'Protection of federal employees who report wrongdoing.',
  ['USOSC'],
  ['workforce'],
);
agency(
  'NEA',
  'National Endowment for the Arts',
  'Access to arts programs and creative learning.',
  ['Arts Endowment'],
  ['health', 'education'],
);
agency(
  'FCA',
  'Farm Credit Administration',
  'Oversight of lending to farms and rural communities.',
  ['Farm Credit'],
  ['stewardship'],
);
agency(
  'USIBWC',
  'International Boundary and Water Commission',
  'Shared waterways and boundary projects with Mexico.',
  ['IBWC'],
  ['environment'],
);
agency(
  'EXIM',
  'Export-Import Bank of the United States',
  'Financing for American exporters.',
  ['Ex-Im Bank'],
  ['stewardship'],
);
agency(
  'PBGC',
  'Pension Benefit Guaranty Corporation',
  'Protection of private pension benefits.',
  ['Pension Benefit'],
  ['service-delivery'],
);
agency(
  'OGE',
  'Office of Government Ethics',
  'Ethics guidance and financial disclosure for the executive branch.',
  ['USOGE'],
  ['workforce'],
);
agency(
  'NARA',
  'National Archives and Records Administration',
  'Preservation of federal records and public access to history.',
  ['National Archives'],
  ['veterans', 'technology'],
);

function story(
  key: string,
  agencyKey: string,
  day: string,
  type: string,
  title: string,
  summary: string,
  entityIds: string[],
  source: string,
) {
  sampleUpdates.push({
    id: 'update-' + key,
    agencyId: 'agency-' + agencyKey,
    date: '2026-' + day,
    type,
    title,
    summary,
    entityIds,
    source,
  });
}

// Each objective includes a dated example of what has changed. The tree
// serializes to flat rows so the app only needs the catalog contract.
type Objective = [key: string, title: string, day: string, headline: string, detail: string];
type Goal = [
  key: string,
  title: string,
  summary: string,
  topics: string[],
  objectives: Objective[],
];

function plan(key: string, title: string, summary: string, goals: Goal[]) {
  const planId = 'strategy-' + key;
  sampleEntities.push({
    id: planId,
    kind: 'strategy',
    title,
    summary,
    parentId: 'agency-' + key,
  });
  for (const [goal, name, description, topics, objectives] of goals) {
    const goalId = 'goal-' + key + '-' + goal;
    sampleEntities.push({
      id: goalId,
      kind: 'goal',
      title: name,
      summary: description,
      parentId: planId,
      topicIds: topics.map((id) => 'topic-' + id),
    });
    for (const [code, label, day, headline, detail] of objectives) {
      const id = 'objective-' + key + '-' + code;
      sampleEntities.push({
        id,
        kind: 'objective',
        title: label,
        summary: detail,
        parentId: goalId,
      });
      story(key + '-' + code, key, day, 'Objective update', headline, detail, [id], title);
    }
  }
}

plan(
  'gsa',
  'GSA Digital Services Strategy',
  'Make federal services easier to use and less costly to run.',
  [
    [
      'services',
      'Simplify common federal services',
      'Remove barriers that prevent people from finishing a task online.',
      ['service-delivery', 'technology'],
      [
        [
          'forms',
          'Cut repeat questions on federal forms',
          '12-14',
          'A shared form replaces three rounds of data entry',
          'Applicants enter their business address once. Three offices now reuse it when reviewing the same application.',
        ],
        [
          'mobile',
          'Make applications work on a phone',
          '11-18',
          'Applicants can photograph supporting documents',
          'A mobile upload now checks image quality before applicants leave the page, reducing requests for a new copy.',
        ],
      ],
    ],
    [
      'buying',
      'Reduce duplicate purchases',
      'Pool common orders and give buyers comparable prices.',
      ['efficiency', 'stewardship'],
      [
        [
          'licenses',
          'Reuse unused software licenses',
          '12-10',
          'Agencies reclaim 4,200 unused licenses',
          'Buyers can check for available seats across their agency before placing a new software order.',
        ],
        [
          'pricing',
          'Compare contract prices across offices',
          '11-12',
          'Buyers see the last price paid for common items',
          'An order history now shows delivery charges alongside unit prices for the 200 most purchased supplies.',
        ],
      ],
    ],
  ],
);

plan(
  'opm',
  'Federal Workforce Strategy',
  'Give agencies stronger hiring tools and employees more ways to develop skills.',
  [
    [
      'hiring',
      'Shorten the path to a federal job',
      'Reduce delays between application and offer.',
      ['workforce', 'efficiency'],
      [
        [
          'offers',
          'Reduce time to a tentative offer',
          '12-11',
          'Hiring teams cut a week from offer reviews',
          'Supervisors can review a candidate while HR checks qualifications. The pilot now covers six job series.',
        ],
        [
          'pools',
          'Share lists of qualified candidates',
          '11-22',
          'One interview opens roles at four agencies',
          'Applicants can opt into a common list for budget analyst roles without submitting a second application.',
        ],
      ],
    ],
    [
      'skills',
      'Grow skills across the civil service',
      'Give staff practice with tools used in federal work.',
      ['workforce', 'education'],
      [
        [
          'rotations',
          'Offer short assignments across agencies',
          '12-04',
          'First rotation cohort completes 90-day placements',
          'Teams paired 36 analysts with offices that needed help building program dashboards.',
        ],
        [
          'mentors',
          'Match new employees with career mentors',
          '11-08',
          'Mentor matching expands beyond headquarters',
          'Regional employees can find mentors by job series and time zone across 14 locations.',
        ],
      ],
    ],
  ],
);

plan(
  'va',
  'VA Access to Care Plan',
  'Help veterans reach a care team and navigate benefits close to home.',
  [
    [
      'care',
      'Bring care closer to veterans',
      'Expand local and virtual care options in rural areas.',
      ['veterans', 'health'],
      [
        [
          'clinics',
          'Expand evening appointments',
          '12-15',
          'Eight clinics add evening visits',
          'Veterans who work daytime shifts can now book primary care visits after 5 p.m. twice a week.',
        ],
        [
          'virtual',
          'Connect rural patients with specialists',
          '11-21',
          'Specialists join local clinic visits by video',
          'Nurses in five rural clinics can bring a specialist into the room without a second trip for the patient.',
        ],
      ],
    ],
    [
      'benefits',
      'Make benefits easier to navigate',
      'Give veterans a clearer view of each step in a claim.',
      ['veterans', 'service-delivery'],
      [
        [
          'claims',
          'Explain the next step in a claim',
          '12-08',
          'Claim status pages now list missing records',
          'A checklist shows which documents VA already holds and what the applicant still needs to send.',
        ],
        [
          'records',
          'Reduce requests for duplicate records',
          '11-14',
          'One upload can support multiple benefit claims',
          'Veterans can select an existing service record when opening a second application.',
        ],
      ],
    ],
  ],
);

plan(
  'hhs',
  'HHS Community Health Strategy',
  'Coordinate local care and spot public health needs sooner.',
  [
    [
      'access',
      'Close gaps in primary care',
      'Bring routine visits and referrals into communities with few providers.',
      ['health', 'service-delivery'],
      [
        [
          'referrals',
          'Follow up on specialist referrals',
          '12-09',
          'Clinics spot referrals that still need a booking',
          'A weekly list flags patients waiting more than ten days so coordinators can help schedule a visit.',
        ],
        [
          'mobile',
          'Route mobile clinics to underserved areas',
          '11-24',
          'Mobile clinics add stops near transit hubs',
          'Four routes now stop at bus stations on market days after residents reported difficulty reaching existing sites.',
        ],
      ],
    ],
    [
      'data',
      'Detect emerging health needs',
      'Make local reporting faster and easier to compare.',
      ['health', 'technology'],
      [
        [
          'reports',
          'Shorten the reporting cycle',
          '12-01',
          'Hospitals share capacity figures daily',
          'A common file format replaces weekly spreadsheet reconciliation for 28 hospitals.',
        ],
        [
          'quality',
          'Catch reporting gaps before publication',
          '11-07',
          'Health teams see missing counties on a map',
          'The new map distinguishes places with no cases from those that have yet to submit a report.',
        ],
      ],
    ],
  ],
);

plan(
  'dot',
  'National Transportation Strategy',
  'Keep roads and transit reliable for travelers and freight.',
  [
    [
      'bridges',
      'Keep bridges in good repair',
      'Schedule work before wear leads to closures.',
      ['infrastructure', 'efficiency'],
      [
        [
          'inspections',
          'Prioritize overdue bridge inspections',
          '12-13',
          'Inspectors clear a backlog of 68 bridge reviews',
          'Regional coordinators grouped nearby bridges into a single trip to reduce time on the road.',
        ],
        [
          'repairs',
          'Coordinate maintenance windows',
          '11-23',
          'Neighboring counties stagger bridge repairs',
          'A shared detour calendar keeps one crossing open on each of three freight corridors.',
        ],
      ],
    ],
    [
      'transit',
      'Improve access to public transit',
      'Help passengers plan safe trips across routes and operators.',
      ['infrastructure', 'service-delivery'],
      [
        [
          'elevators',
          'Publish accessible route information',
          '12-05',
          'Transit maps flag closed elevators',
          'Riders can check station access before leaving home and see the closest accessible alternative.',
        ],
        [
          'transfers',
          'Coordinate transfers across routes',
          '11-06',
          'Rural bus routes align with the first morning train',
          'Three operators shifted departure times so commuters can make a connection without a long wait.',
        ],
      ],
    ],
  ],
);

plan(
  'doj',
  'Justice Services Strategy',
  'Make legal services accessible and protect sensitive case information.',
  [
    [
      'access',
      'Connect people with legal assistance',
      'Make help easier to find regardless of location or language.',
      ['service-delivery', 'education'],
      [
        [
          'help',
          'Extend walk-in legal help hours',
          '12-12',
          'Legal aid desks open on Saturdays',
          'Volunteer teams at six sites now guide visitors through filing requirements on the first Saturday of each month.',
        ],
        [
          'language',
          'Improve access to interpreters',
          '11-29',
          'Visitors can request an interpreter before arrival',
          'A language preference on the appointment form helps staff arrange interpretation in advance.',
        ],
      ],
    ],
    [
      'records',
      'Protect case records',
      'Control access to documents throughout a case.',
      ['cybersecurity', 'security'],
      [
        [
          'permissions',
          'Review case access at handoff',
          '12-06',
          'Case transfers trigger a permissions review',
          'A closing checklist asks supervisors to confirm who still needs access after each team handoff.',
        ],
        [
          'exchange',
          'Move files through protected channels',
          '11-10',
          'Field offices retire email attachments for case files',
          'A secure transfer portal now records when a partner receives a document.',
        ],
      ],
    ],
  ],
);

plan(
  'dhs',
  'National Preparedness Strategy',
  'Help communities prepare for disruptions and restore critical services.',
  [
    [
      'recovery',
      'Speed disaster recovery',
      'Get supplies and recovery teams to affected areas sooner.',
      ['security', 'infrastructure'],
      [
        [
          'shelters',
          'Map accessible shelter capacity',
          '12-15',
          'Emergency planners map backup power at shelters',
          'County teams added generator capacity and accessible entrances to 180 shelter records.',
        ],
        [
          'supplies',
          'Move emergency supplies closer to residents',
          '11-19',
          'Supply depots open along alternate routes',
          'Regional teams tested two new delivery routes that avoid bridges vulnerable to seasonal flooding.',
        ],
      ],
    ],
    [
      'networks',
      'Strengthen shared network defenses',
      'Prepare local partners to recognize incidents and restore operations.',
      ['cybersecurity', 'security'],
      [
        [
          'alerts',
          'Speed up incident notification',
          '12-03',
          'Regional teams test a shared alert channel',
          'During a joint exercise, utility operators received the same warning as local response teams within minutes.',
        ],
        [
          'practice',
          'Practice service restoration',
          '11-05',
          'Counties run a day without network access',
          'A continuity exercise tested which services local offices could still deliver during a prolonged outage.',
        ],
      ],
    ],
  ],
);

plan(
  'epa',
  'Clean Air and Water Strategy',
  'Help communities track environmental conditions and protect local water supplies.',
  [
    [
      'water',
      'Protect drinking water',
      'Help water systems detect risks and prioritize repairs.',
      ['environment', 'infrastructure'],
      [
        [
          'pipes',
          'Inventory aging service lines',
          '12-07',
          'Utilities map 30,000 household water connections',
          'A new address lookup lets residents confirm the material used in their service line and request an inspection.',
        ],
        [
          'sampling',
          'Extend testing to small systems',
          '11-28',
          'Mobile labs reach remote water systems',
          'Technicians can now test samples on site instead of shipping them to a regional laboratory.',
        ],
      ],
    ],
    [
      'air',
      'Improve local air monitoring',
      'Give residents timely information about neighborhood air quality.',
      ['health', 'environment'],
      [
        [
          'smoke',
          'Track smoke near schools',
          '12-02',
          'School districts add smoke monitors near playgrounds',
          'School staff can check conditions at individual campuses before deciding whether to move activities indoors.',
        ],
        [
          'sensors',
          'Compare readings across sensors',
          '11-04',
          'Monitoring stations check neighborhood sensors',
          'Volunteers brought sensors to reference stations for calibration before the winter monitoring season.',
        ],
      ],
    ],
  ],
);

plan(
  'treas',
  'Treasury Financial Stewardship Plan',
  'Make public spending easier to trace and federal payments more reliable.',
  [
    [
      'spending',
      'Improve oversight of taxpayer dollars',
      'Give agencies and the public a clearer picture of federal awards.',
      ['stewardship', 'efficiency'],
      [
        [
          'grants',
          'Match grants to public award records',
          '12-14',
          'Grant reviewers trace payments to original awards',
          'A common award number links each installment to the agreement, including amendments and extensions.',
        ],
        [
          'invoices',
          'Catch duplicate invoices earlier',
          '11-26',
          'A second check flags repeat invoices before payment',
          'Reviewers can compare invoice numbers across offices when the same vendor submits two bills for one purchase.',
        ],
      ],
    ],
    [
      'payments',
      'Deliver benefits on time',
      'Reduce delays when payment information changes.',
      ['stewardship', 'service-delivery'],
      [
        [
          'returns',
          'Resolve returned deposits faster',
          '12-05',
          'Payment teams get same-day deposit return notices',
          'A new queue shows the reason for a return and routes it to the office that can correct the record.',
        ],
        [
          'status',
          'Help recipients locate missing payments',
          '11-15',
          'Call center staff can trace a payment in one screen',
          'A payment timeline shows the original issue date, any return and when a replacement was sent.',
        ],
      ],
    ],
  ],
);

plan(
  'ed',
  'Student Opportunity Strategy',
  'Help students enter college and stay on track through graduation.',
  [
    [
      'aid',
      'Make financial aid easier to use',
      'Clarify the cost of attendance and reduce delays in applications.',
      ['education', 'service-delivery'],
      [
        [
          'offers',
          'Make aid offers comparable',
          '12-12',
          'Colleges separate loans from grants on aid letters',
          'Students at 45 campuses can compare what they would need to borrow after grants and scholarships.',
        ],
        [
          'verification',
          'Reduce delays in verifying applications',
          '11-20',
          'Families receive a single request for missing information',
          'Schools combine follow-up questions so families can resolve several issues with one response.',
        ],
      ],
    ],
    [
      'completion',
      'Help students finish a degree',
      'Connect students with advising and practical support before they leave college.',
      ['education'],
      [
        [
          'credits',
          'Recognize transfer credits sooner',
          '12-03',
          'Students see which credits will transfer before applying',
          'Partner colleges published course equivalencies for their most common transfer paths.',
        ],
        [
          'advising',
          'Offer advising outside working hours',
          '11-03',
          'Working students fill evening advising sessions',
          'A pilot at ten community colleges added 600 appointments after the end of the standard workday.',
        ],
      ],
    ],
  ],
);

plan(
  'doe',
  'Reliable Energy Strategy',
  'Modernize public buildings and help communities maintain power during disruptions.',
  [
    [
      'grid',
      'Build a more resilient grid',
      'Address equipment shortages and improve backup capacity.',
      ['infrastructure', 'security'],
      [
        [
          'spares',
          'Share spare transformers',
          '12-09',
          'Utilities open a regional exchange for spare parts',
          'Crews can locate compatible transformers at nearby facilities before placing an emergency order.',
        ],
        [
          'storage',
          'Expand backup power at critical sites',
          '11-30',
          'Community clinics test battery backup systems',
          'A planned outage helped staff measure how long vaccine refrigeration and essential equipment could run.',
        ],
      ],
    ],
    [
      'buildings',
      'Reduce energy use in federal buildings',
      'Use operating data to identify low-cost upgrades.',
      ['environment', 'efficiency'],
      [
        [
          'lighting',
          'Replace high-use lighting',
          '12-01',
          'Warehouse lighting upgrades cut overnight demand',
          'New controls dim fixtures in empty aisles while keeping active loading areas fully lit.',
        ],
        [
          'meters',
          'Detect energy use after hours',
          '11-13',
          'Building managers spot unexpected weekend loads',
          'Hourly meter reports uncovered ventilation systems running on weekday schedules in three empty buildings.',
        ],
      ],
    ],
  ],
);

plan(
  'usda',
  'Rural Opportunity Plan',
  'Strengthen rural infrastructure and access to nutritious food.',
  [
    [
      'access',
      'Connect rural communities',
      'Bring reliable internet and water services to small towns.',
      ['infrastructure', 'technology'],
      [
        [
          'broadband',
          'Reach farms beyond existing broadband routes',
          '12-06',
          'Farmers map gaps in last-mile internet coverage',
          'Field tests at working farms helped engineers identify roads that coverage models had marked as served.',
        ],
        [
          'permits',
          'Coordinate permits for shared construction',
          '11-20',
          'One trench carries water lines and fiber',
          'Two counties aligned construction schedules to avoid digging up newly paved roads for a second utility.',
        ],
      ],
    ],
    [
      'nutrition',
      'Improve access to local food',
      'Match schools and community programs with regional growers.',
      ['health', 'education'],
      [
        [
          'schools',
          'Bring seasonal produce to schools',
          '12-02',
          'School menus follow the local harvest calendar',
          'Districts coordinated orders with growers before planting so kitchens can plan for fresh produce in the fall.',
        ],
        [
          'storage',
          'Expand cold storage at food hubs',
          '11-11',
          'Rural food banks share refrigerated storage',
          'Eight food banks can reserve space at a central hub when weekly deliveries exceed local capacity.',
        ],
      ],
    ],
  ],
);

plan(
  'dol',
  'Pathways to Work Strategy',
  'Help people translate training and prior experience into new careers.',
  [
    [
      'training',
      'Expand paid training opportunities',
      'Make apprenticeships accessible to workers outside major cities.',
      ['education', 'workforce'],
      [
        [
          'apprentices',
          'Build apprenticeship networks',
          '12-07',
          'Small employers share an apprenticeship classroom',
          'Ten manufacturers pooled enrollment to offer a course that no individual shop could fill alone.',
        ],
        [
          'tuition',
          'Publish training costs up front',
          '11-22',
          'Course listings now show tool and exam fees',
          'Students comparing certifications can see required costs beyond tuition before signing up.',
        ],
      ],
    ],
    [
      'transition',
      'Connect veterans with civilian roles',
      'Translate military experience into qualifications employers recognize.',
      ['veterans', 'workforce'],
      [
        [
          'credentials',
          'Recognize military training for civilian licenses',
          '12-02',
          'Veteran mechanics get credit for training completed in service',
          'Licensing boards published which modules count toward a credential and which still require an exam.',
        ],
        [
          'coaching',
          'Pair transitioning service members with job coaches',
          '11-15',
          'Career coaching begins before separation',
          'Coaches help service members prepare work samples and schedule interviews while still at their duty station.',
        ],
      ],
    ],
  ],
);

plan(
  'doc',
  'Commerce Data Strategy',
  'Help businesses and communities use public data while protecting personal information.',
  [
    [
      'data',
      'Make economic data easier to reuse',
      'Publish consistent, machine-readable regional indicators.',
      ['technology', 'efficiency'],
      [
        [
          'exports',
          'Standardize regional data exports',
          '12-13',
          'County reports use the same geographic codes',
          'Analysts can combine employment and business data without manually reconciling local naming conventions.',
        ],
        [
          'revisions',
          'Explain revisions to published data',
          '11-17',
          'Revised estimates come with a change log',
          'A new column explains whether a figure changed because of updated records or a different method.',
        ],
      ],
    ],
    [
      'privacy',
      'Protect people represented in public data',
      'Check small groups for privacy risks before sharing information.',
      ['cybersecurity', 'technology'],
      [
        [
          'checks',
          'Test tables for disclosure risks',
          '12-04',
          'Analysts catch small-cell risks before publication',
          'A review tool highlights combinations of fields that could single out an individual respondent.',
        ],
        [
          'samples',
          'Provide safe practice datasets',
          '11-07',
          'Synthetic survey records open a training lab to students',
          'Students can practice linking records with the same structure as the survey without accessing personal information.',
        ],
      ],
    ],
  ],
);

plan(
  'eop',
  'Government-wide AI Action Plan',
  'Coordinate the use and evaluation of AI in federal services.',
  [
    [
      'reviews',
      'Evaluate tools before deployment',
      'Give agencies repeatable ways to check quality and risk.',
      ['technology', 'cybersecurity'],
      [
        [
          'testing',
          'Share evaluation methods across agencies',
          '12-10',
          'Agencies compare tools on the same sample tasks',
          'Testers used fictional case files to check whether each tool could identify missing information without inventing details.',
        ],
        [
          'oversight',
          'Document where human review is required',
          '11-27',
          'Project teams map decisions that need a second look',
          'Reviewers marked the steps where a staff member must confirm a suggested action before a case can move forward.',
        ],
      ],
    ],
    [
      'training',
      'Prepare staff to use AI responsibly',
      'Build practical judgment through supervised exercises.',
      ['technology', 'workforce'],
      [
        [
          'practice',
          'Offer team-based practice sessions',
          '12-06',
          'Supervisors test an AI workshop built around daily tasks',
          'Teams compared meeting summaries against transcripts and documented which omissions would change an assignment.',
        ],
        [
          'library',
          'Share lessons from completed pilots',
          '11-09',
          'A public library pairs pilot results with test methods',
          'Program managers can see which tasks saved time and where additional checks offset those gains.',
        ],
      ],
    ],
  ],
);

// Additional publications can link more than one branch of the catalog.
story(
  'forms-pilot',
  'gsa',
  '12-22',
  'Performance report',
  'A shorter application saves small businesses 18 minutes',
  'GSA and SBA tested a single application for two contracting programs. Removing 14 repeated questions cut the median completion time from 42 minutes to 24.',
  ['objective-gsa-forms', 'agency-sba'],
  'GSA and SBA · Application pilot report',
);

story(
  'hiring-exchange',
  'opm',
  '12-21',
  'Cross-agency effort',
  'Six agencies open a shared hiring list for data scientists',
  'Candidates can now choose several agencies after one technical assessment. Hiring managers can see who is available, where they want to work and when they can start.',
  ['objective-opm-pools', 'topic-technology', 'agency-doc'],
  'OPM · Hiring exchange bulletin',
);

story(
  'claims-tracker',
  'va',
  '12-20',
  'Objective update',
  'Veterans can see what’s holding up a claim',
  'The new tracker separates records VA is gathering from documents veterans need to send. In the first month, calls asking about claim status fell by 22%.',
  ['objective-va-claims'],
  'VA · Benefits service review',
);

story(
  'ai-test-cases',
  'eop',
  '12-19',
  'Plan publication',
  'New AI testing plan starts with the questions people ask most',
  'The first 50 test cases cover benefits, permits and tax deadlines. Each answer must point to a source that a federal employee can check.',
  ['strategy-eop', 'objective-eop-testing'],
  'Government-wide AI Action Plan · Test cases',
);

story(
  'procurement',
  'gsa',
  '12-18',
  'Announcement',
  'Contracting officers can check for spare licenses before buying',
  'A new search across 23 software agreements shows available seats and the office that can transfer them. The first transfers took two business days.',
  ['objective-gsa-licenses'],
  'GSA · Acquisition bulletin',
);

story(
  'telehealth',
  'hhs',
  '12-17',
  'Cross-agency effort',
  'Community clinics host video visits for rural veterans',
  'VA specialists and local health centers are sharing exam rooms in eight counties. The first patients avoided an average round trip of 74 miles.',
  ['objective-hhs-referrals', 'objective-va-virtual'],
  'HHS and VA · Rural access partnership',
);

story(
  'bridge-report',
  'dot',
  '12-16',
  'Performance report',
  'Bridge teams finish inspections before winter closures',
  'Inspectors covered 96% of the planned mountain routes by November. The remaining sites are scheduled for the first clear days of spring.',
  ['goal-dot-bridges'],
  'DOT · Regional bridge review',
);

story(
  'preparedness',
  'dhs',
  '12-16',
  'Plan publication',
  'New preparedness plan puts local dispatchers at the center of drills',
  'County dispatchers will lead the first 30 minutes of each exercise. Regional officials will track how quickly outages reach nearby utilities.',
  ['strategy-dhs', 'objective-dhs-alerts'],
  'DHS · National Preparedness Strategy',
);

// The wider agency directory has its own announcements even where a full
// strategic plan is not available in this preview.
const announcements: [string, string, string, string][] = [
  [
    'nasa',
    '12-15',
    'Students work with new satellite imagery',
    'Teachers can download paired images of the same watershed across seasons and compare how far snow cover extends.',
  ],
  [
    'ssa',
    '12-14',
    'Callers can keep their place without staying on hold',
    'A callback option gives callers a time window and returns them to the next available representative.',
  ],
  [
    'usaid',
    '11-13',
    'Field teams compare delivery times for medical supplies',
    'A common log tracks how long shipments spend at each transfer point before they reach a clinic.',
  ],
  [
    'state',
    '12-12',
    'Passport offices release unused appointments each morning',
    'Travelers can book canceled appointments online instead of calling several locations to find an opening.',
  ],
  [
    'doi',
    '12-11',
    'Park crews map stream crossings after heavy rains',
    'Trail teams added 46 sites to the inspection list and shared the map with search and rescue partners.',
  ],
  [
    'sba',
    '11-10',
    'Local lenders test a shorter loan checklist',
    'The checklist separates paperwork required at application from records lenders can request later.',
  ],
  [
    'hud',
    '12-09',
    'Housing authorities coordinate repairs across properties',
    'A shared contractor calendar helps residents see when building work will start and which entrances will stay open.',
  ],
  [
    'dod',
    '11-08',
    'Installation teams compare staffing needs for exercises',
    'Planners identified overlapping shifts that could be covered with one rotating support team.',
  ],
  [
    'nsf',
    '12-07',
    'Community colleges get time on research computers',
    'A new reservation schedule sets aside weekend sessions for students working on their first computing projects.',
  ],
  [
    'nrc',
    '12-06',
    'Inspectors test emergency contact lists after hours',
    'A regional exercise measured how quickly control rooms and local emergency managers could reach one another.',
  ],
  [
    'ftc',
    '12-05',
    'Consumer reports help flag recurring impersonation scams',
    'Reviewers grouped similar complaints across states so investigators can recognize the same campaign under different names.',
  ],
  [
    'sec',
    '12-04',
    'Investors can compare fees across fund filings',
    'A common table shows annual charges for each fund alongside the date of the latest disclosure.',
  ],
  [
    'arc',
    '12-03',
    'Small towns share engineering support for water projects',
    'A regional roster connects local officials with engineers who can review designs before grant deadlines.',
  ],
  [
    'csosa',
    '12-02',
    'Evening classes pair job searches with digital skills',
    'Participants practice writing resumes and submitting applications with a counselor available for individual feedback.',
  ],
  [
    'fec',
    '12-01',
    'Campaign filers can preview disclosure errors',
    'A draft check identifies missing dates and totals that do not reconcile before a report is submitted.',
  ],
  [
    'oshrc',
    '11-30',
    'Online scheduling shortens the wait for a hearing date',
    'Parties can select common dates from a calendar in place of separate rounds of correspondence.',
  ],
  [
    'sss',
    '11-29',
    'Registration confirmations are easier to retrieve',
    'A redesigned lookup shows where to find a confirmation number and how to request a correction.',
  ],
  [
    'nlrb',
    '11-28',
    'Case teams share a hearing preparation checklist',
    'Regional offices can identify missing exhibits earlier and reduce last-minute scheduling changes.',
  ],
  [
    'usitc',
    '11-27',
    'Trade data downloads include a record of revisions',
    'Analysts can identify which figures changed since the last release without comparing every row.',
  ],
  [
    'osc',
    '11-26',
    'Supervisors practice responding to protected disclosures',
    'A workshop uses fictional workplace scenarios to teach managers how to route concerns and protect employees.',
  ],
  [
    'nea',
    '11-25',
    'Community arts programs partner with rural clinics',
    'Local artists and health teams created weekly workshops for older adults who have limited access to group activities.',
  ],
  [
    'fca',
    '11-24',
    'Examiners compare rural lending patterns across regions',
    'A quarterly review highlights where loan terms have changed most for new borrowers.',
  ],
  [
    'usibwc',
    '11-23',
    'Water teams publish river sampling locations',
    'A public map shows the collection schedule and most recent reading for each monitoring station.',
  ],
  [
    'exim',
    '11-22',
    'Small exporters get an early financing estimate',
    'Businesses can compare potential repayment schedules before assembling a full application.',
  ],
  [
    'pbgc',
    '11-21',
    'Pension applicants can check document status online',
    'A receipt list shows which forms have cleared review and where a signature is missing.',
  ],
  [
    'oge',
    '11-20',
    'New employees can book short ethics consultations',
    'Advisers set aside time each week for questions about outside activities and financial disclosures.',
  ],
  [
    'nara',
    '11-19',
    'Veterans can track service record requests online',
    'The status page shows when staff locate a file, begin scanning and send a copy to the requester.',
  ],
];
for (const [key, day, title, summary] of announcements) {
  const agencyId = 'agency-' + key;
  const publisher = sampleEntities.find((e) => e.id === agencyId);
  story(
    key + '-brief',
    key,
    day,
    'Announcement',
    title,
    summary,
    [agencyId],
    publisher?.short + ' · Agency bulletin',
  );
}
