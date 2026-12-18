import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_REQUIREMENTS_PER_CHANGE,
  checkChange,
  checkDesign,
  checkIds,
  checkRequirements,
  definedIds,
  findVagueWord,
  isEars,
  parseSpec,
  removedIds,
  uncoveredIds,
} from './lib.mjs';

const DELTA = `# Spec Delta

## Purpose

Orders the stops of a trip so the route is as short as possible.

## ADDED Requirements

### Requirement: REQ-9-1 Order stops by distance
WHEN a trip has 3 or more stops, the system SHALL order them by nearest neighbour from the first stop.

#### Scenario: Three stops
- **WHEN** stops are A(0,0), C(0,2), B(0,1)
- **THEN** the order is A, B, C

### Requirement: REQ-9-2 Keep a single stop
The system SHALL return a one-stop trip unchanged.

#### Scenario: One stop
- **WHEN** the trip has only A
- **THEN** the order is A

## REMOVED Requirements

### Requirement: REQ-9-0 Old ordering
**Reason**: replaced
**Migration**: none
`;

const requirement = (overrides) => ({
  header: 'REQ-9-1 Order stops',
  id: 'REQ-9-1',
  line: 3,
  section: 'added',
  description: 'The system SHALL order stops.',
  scenarios: 1,
  body: '',
  ...overrides,
});

describe('parseSpec', () => {
  const reqs = parseSpec(DELTA);

  it('reads each requirement with its section, ID, text and scenario count', () => {
    assert.deepEqual(
      reqs.map(({ id, section, scenarios, line }) => ({
        id,
        section,
        scenarios,
        line,
      })),
      [
        { id: 'REQ-9-1', section: 'added', scenarios: 1, line: 9 },
        { id: 'REQ-9-2', section: 'added', scenarios: 1, line: 16 },
        { id: 'REQ-9-0', section: 'removed', scenarios: 0, line: 25 },
      ],
    );
    assert.equal(
      reqs[0].description,
      'WHEN a trip has 3 or more stops, the system SHALL order them by nearest neighbour from the first stop.',
    );
  });

  it('accepts only REQ-<issue>-<number> IDs', () => {
    const [plain, other, issue, noIssue] = parseSpec(
      '## Requirements\n### Requirement: REQ-9-12 Order stops\nx\n### Requirement: ROUTE-1 Order stops\nx\n### Requirement: PBI-9 Order stops\nx\n### Requirement: REQ-12 Order stops\nx\n',
    );
    assert.equal(plain.id, 'REQ-9-12');
    assert.equal(other.id, null);
    assert.equal(issue.id, null);
    assert.equal(noIssue.id, null);
  });

  it('leaves the ID empty when the header has none', () => {
    const [req] = parseSpec(
      '## Requirements\n### Requirement: Order stops\nThe system SHALL x.\n',
    );
    assert.equal(req.id, null);
    assert.equal(req.section, 'requirements');
  });

  it('ignores HTML comments in the requirement text', () => {
    const [req] = parseSpec(
      '## ADDED Requirements\n### Requirement: A-1 x\n<!-- note -->\nThe system SHALL x.\n',
    );
    assert.equal(req.description, 'The system SHALL x.');
  });
});

describe('isEars', () => {
  for (const text of [
    'The system SHALL return 404.',
    'the system SHALL return 404.',
    'WHEN a stop is added, the system SHALL reorder the trip.',
    'WHILE the trip is shared, the system SHALL hide private notes.',
    'IF the place is 200 m away, THEN the system SHALL reject the check-in.',
    'WHERE sharing is enabled, the system SHALL create a public link.',
    'WHILE offline, WHEN a stop is added, the system SHALL queue it.',
    'WHEN stops are A, B, C, the system SHALL keep A first.',
  ]) {
    it(`accepts "${text}"`, () => assert.equal(isEars(text), true));
  }

  for (const text of [
    'Users can reorder stops.',
    'The system should reorder stops.',
    'When a stop is added the system SHALL reorder.',
    'IF the place is far, the system SHALL reject.',
    'The app SHALL reorder stops.',
  ]) {
    it(`rejects "${text}"`, () => assert.equal(isEars(text), false));
  }
});

describe('findVagueWord', () => {
  it('finds vague words case-insensitively', () => {
    assert.equal(findVagueWord('The page SHALL load Fast.'), 'Fast');
    assert.equal(findVagueWord('a user-friendly error'), 'user-friendly');
    assert.equal(findVagueWord('cities, etc.'), 'etc');
  });

  it('does not match inside longer words or comments', () => {
    assert.equal(findVagueWord('breakfast and steady easting'), null);
    assert.equal(findVagueWord('<!-- keep it simple -->ok'), null);
  });
});

describe('checkRequirements', () => {
  it('accepts a requirement with ID, EARS text and a scenario', () => {
    assert.deepEqual(checkRequirements('s.md', [requirement()]), []);
  });

  it('reports a missing ID, non-EARS text, no scenario and vague words', () => {
    const errors = checkRequirements('s.md', [
      requirement({
        id: null,
        header: 'Order stops',
        description: 'Stops get ordered.',
        scenarios: 0,
        body: 'quickly',
      }),
    ]);
    assert.equal(errors.length, 4);
    assert.match(errors[0], /^s\.md:3 requirement "Order stops" has no ID/);
    assert.match(errors[1], /not EARS/);
    assert.match(errors[2], /has no scenario/);
    assert.match(errors[3], /vague word "quickly"/);
  });

  it('skips REMOVED and RENAMED entries', () => {
    const errors = checkRequirements('s.md', [
      requirement({ section: 'removed', id: null, description: '' }),
      requirement({ section: 'renamed', id: null, description: '' }),
    ]);
    assert.deepEqual(errors, []);
  });
});

describe('definedIds / removedIds', () => {
  const reqs = parseSpec(DELTA);

  it('splits defined and removed IDs', () => {
    assert.deepEqual(definedIds(reqs), ['REQ-9-1', 'REQ-9-2']);
    assert.deepEqual(removedIds(reqs), ['REQ-9-0']);
  });
});

describe('checkIds', () => {
  const main = [
    {
      file: 'specs/route/spec.md',
      requirements: [requirement({ section: 'requirements' })],
    },
  ];

  it('accepts MODIFIED requirements that reuse a main ID', () => {
    const changes = [
      {
        name: 'c',
        specs: [
          {
            file: 'd.md',
            requirements: [requirement({ section: 'modified' })],
          },
        ],
      },
    ];
    assert.deepEqual(checkIds(main, changes), []);
  });

  it('rejects an ADDED ID that already exists or is added twice', () => {
    const changes = [
      {
        name: 'a',
        specs: [
          {
            file: 'a.md',
            requirements: [
              requirement(),
              requirement({ id: 'REQ-9-2', line: 9 }),
            ],
          },
        ],
      },
      {
        name: 'b',
        specs: [
          { file: 'b.md', requirements: [requirement({ id: 'REQ-9-2' })] },
        ],
      },
    ];
    assert.deepEqual(checkIds(main, changes), [
      'a.md:3 ADDED REQ-9-1 already exists in specs/route/spec.md:3',
      'b.md:3 duplicate ID REQ-9-2 (also added in a.md:9)',
    ]);
  });

  it('rejects duplicate IDs inside the main specs', () => {
    const errors = checkIds(
      [...main, { file: 'x.md', requirements: [requirement({ line: 7 })] }],
      [],
    );
    assert.deepEqual(errors, [
      'x.md:7 duplicate ID REQ-9-1 (also in specs/route/spec.md:3)',
    ]);
  });
});

describe('checkChange', () => {
  const proposal =
    '## Why\nx\n## Out of scope\n- y\n## Unchanged behavior\n- z\n';
  const specsWith = (count) => [
    {
      file: 'd.md',
      requirements: Array.from({ length: count }, (_, i) =>
        requirement({ id: `REQ-9-${i + 1}` }),
      ),
    },
  ];

  it(`accepts up to ${MAX_REQUIREMENTS_PER_CHANGE} requirements with both sections`, () => {
    assert.deepEqual(
      checkChange({ name: 'c', proposal, specs: specsWith(7) }),
      [],
    );
  });

  it('rejects 8 requirements', () => {
    assert.deepEqual(
      checkChange({ name: 'c', proposal, specs: specsWith(8) }),
      ['change c: 8 requirements (max 7); split it by user-visible outcome'],
    );
  });

  it('requires Out of scope and Unchanged behavior in the proposal', () => {
    assert.deepEqual(
      checkChange({ name: 'c', proposal: '## Why\nx\n', specs: specsWith(1) }),
      [
        'change c: proposal.md has no "## Out of scope" section',
        'change c: proposal.md has no "## Unchanged behavior" section',
      ],
    );
  });

  it('skips the design check when there is no design.md (Quick tier)', () => {
    assert.deepEqual(
      checkChange({ name: 'c', proposal, design: null, specs: specsWith(1) }),
      [],
    );
  });

  it('checks design.md when it exists', () => {
    assert.deepEqual(
      checkChange({
        name: 'c',
        proposal,
        design: '## Context\ntext only\n',
        specs: specsWith(1),
      }),
      [
        'change c: design.md has no "## Design at a glance" section',
        'change c: design.md has no "| Topic | Choice | Rejected |" table',
        'change c: design.md has no Mermaid diagram (```mermaid block)',
      ],
    );
  });
});

describe('checkDesign', () => {
  const GOOD = [
    '## Context',
    'x',
    '## Design at a glance',
    '| Topic | Choice | Rejected |',
    '| --- | --- | --- |',
    '| Tokens | JWT | Sessions |',
    '```mermaid',
    'flowchart LR',
    '  A --> B',
    '```',
  ].join('\n');

  it('accepts a glance table and a Mermaid diagram', () => {
    assert.deepEqual(checkDesign('c', GOOD), []);
  });

  it('accepts extra spaces in the heading and table header', () => {
    const text = GOOD.replace(
      '## Design at a glance',
      '##   Design at a glance  ',
    ).replace('| Topic | Choice | Rejected |', '|Topic|  Choice |Rejected|');
    assert.deepEqual(checkDesign('c', text), []);
  });

  it('rejects a missing glance heading', () => {
    assert.deepEqual(
      checkDesign('c', GOOD.replace('## Design at a glance', '## Overview')),
      ['change c: design.md has no "## Design at a glance" section'],
    );
  });

  it('rejects a glance heading that is not level 2', () => {
    assert.deepEqual(
      checkDesign(
        'c',
        GOOD.replace('## Design at a glance', '### Design at a glance'),
      ),
      ['change c: design.md has no "## Design at a glance" section'],
    );
  });

  it('rejects a decision table without the Rejected column', () => {
    assert.deepEqual(
      checkDesign(
        'c',
        GOOD.replace('| Topic | Choice | Rejected |', '| Topic | Choice |'),
      ),
      ['change c: design.md has no "| Topic | Choice | Rejected |" table'],
    );
  });

  it('rejects a design without a Mermaid block', () => {
    assert.deepEqual(checkDesign('c', GOOD.replace('```mermaid', '```text')), [
      'change c: design.md has no Mermaid diagram (```mermaid block)',
    ]);
  });

  it('ignores a Mermaid block that is only inside an HTML comment', () => {
    const commented = GOOD.replace(
      '```mermaid\nflowchart LR\n  A --> B\n```',
      '<!--\n```mermaid\nflowchart LR\n```\n-->',
    );
    assert.deepEqual(checkDesign('c', commented), [
      'change c: design.md has no Mermaid diagram (```mermaid block)',
    ]);
  });
});

describe('uncoveredIds', () => {
  const tests = [
    {
      file: 'a.test.ts',
      text: "describe('REQ-9-1 order', () => {}); it('REQ-9-10: x')",
    },
  ];

  it('returns IDs no test cites, without prefix matches', () => {
    assert.deepEqual(uncoveredIds(['REQ-9-1', 'REQ-9-10', 'REQ-9-2'], tests), [
      'REQ-9-2',
    ]);
    assert.deepEqual(
      uncoveredIds(
        ['REQ-9-1'],
        [{ file: 'b.test.ts', text: 'XREQ-9-1 REQ-9-11' }],
      ),
      ['REQ-9-1'],
    );
  });
});
