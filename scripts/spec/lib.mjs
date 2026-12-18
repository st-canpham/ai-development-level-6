// Pure helpers for scripts/spec/check.mjs (no I/O, tested with `node --test`).
// They check the L6 spec rules that `openspec validate --strict` does not:
// requirement IDs, EARS wording, vague words, change size, proposal sections,
// the shape of design.md (decision table, Mermaid diagrams)
// and test coverage of every requirement ID.

export const MAX_REQUIREMENTS_PER_CHANGE = 7;

// Requirement IDs are REQ-<issue>-<number> (REQ-11-1, REQ-11-2, ...): the GitHub
// issue (PBI) the requirement comes from, then its number in that issue. They
// are unique and never reused. PBI-<n> names the issue itself, not a requirement.
export const ID_PATTERN = /^(REQ-\d+-\d+)\s+\S/;

// WHEN/WHILE/WHERE clauses (any order), an optional IF ..., THEN ...,
// then "the system SHALL". "The system SHALL ..." alone is the ubiquitous form.
const EARS_PATTERN =
  /^(?:(?:WHEN|WHILE|WHERE)\s.+?,\s+)*(?:IF\s.+?,\s+THEN\s+)?[Tt]he system SHALL\s/;

export const VAGUE_WORDS = [
  'fast',
  'faster',
  'quickly',
  'quick',
  'slow',
  'friendly',
  'user-friendly',
  'easy',
  'easily',
  'intuitive',
  'appropriate',
  'appropriately',
  'reasonable',
  'reasonably',
  'simple',
  'nice',
  'efficient',
  'robust',
  'seamless',
  'etc',
  'as needed',
  'if possible',
];

const VAGUE_PATTERN = new RegExp(
  `(?<![\\w-])(${VAGUE_WORDS.map((w) => w.replace(/[-]/g, '\\-')).join('|')})(?![\\w-])`,
  'i',
);

// Sections whose requirements describe behavior. REMOVED and RENAMED entries
// only name an existing requirement, so they are not checked for wording.
const BEHAVIOR_SECTIONS = new Set(['', 'requirements', 'added', 'modified']);

const sectionKind = (heading) => {
  const match = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i.exec(
    heading,
  );
  if (match) {
    return match[1].toLowerCase();
  }
  return /^Requirements$/i.test(heading) ? 'requirements' : 'other';
};

const stripComments = (text) => text.replace(/<!--[\s\S]*?-->/g, '');

// Parse one spec file (main or delta) into requirement blocks.
export const parseSpec = (text) => {
  const lines = text.split(/\r?\n/);
  const requirements = [];
  let section = '';
  let current = null;
  let inScenario = false;

  const close = () => {
    if (current) {
      current.description = stripComments(current.descriptionLines.join('\n'))
        .replace(/\s+/g, ' ')
        .trim();
      delete current.descriptionLines;
      requirements.push(current);
    }
    current = null;
    inScenario = false;
  };

  lines.forEach((line, index) => {
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2 && !line.startsWith('###')) {
      close();
      section = sectionKind(h2[1]);
      return;
    }
    const req = /^###\s+Requirement:\s*(.*?)\s*$/.exec(line);
    if (req) {
      close();
      const idMatch = ID_PATTERN.exec(req[1]);
      current = {
        header: req[1],
        id: idMatch ? idMatch[1] : null,
        line: index + 1,
        section,
        descriptionLines: [],
        scenarios: 0,
        body: '',
      };
      return;
    }
    if (/^###\s/.test(line)) {
      close();
      return;
    }
    if (!current) {
      return;
    }
    current.body += `${line}\n`;
    if (/^####\s+Scenario:/.test(line)) {
      current.scenarios += 1;
      inScenario = true;
      return;
    }
    if (!inScenario) {
      current.descriptionLines.push(line);
    }
  });
  close();
  return requirements;
};

export const isEars = (description) => EARS_PATTERN.test(description);

export const findVagueWord = (text) => {
  const match = VAGUE_PATTERN.exec(stripComments(text));
  return match ? match[1] : null;
};

// Check the requirements of one file. Returns a list of error strings.
export const checkRequirements = (file, requirements) => {
  const errors = [];
  for (const req of requirements) {
    if (!BEHAVIOR_SECTIONS.has(req.section)) {
      continue;
    }
    const where = `${file}:${req.line}`;
    if (!req.id) {
      errors.push(
        `${where} requirement "${req.header}" has no ID (expected "### Requirement: REQ-11-1 <name>")`,
      );
    }
    if (!isEars(req.description)) {
      errors.push(
        `${where} ${req.id ?? req.header}: text is not EARS (expected "The system SHALL ...", "WHEN ..., the system SHALL ...", "WHILE ...", "IF ..., THEN the system SHALL ..." or "WHERE ...")`,
      );
    }
    if (req.scenarios === 0) {
      errors.push(`${where} ${req.id ?? req.header}: has no scenario`);
    }
    const vague = findVagueWord(`${req.header}\n${req.body}`);
    if (vague) {
      errors.push(
        `${where} ${req.id ?? req.header}: vague word "${vague}" (use a measurable value)`,
      );
    }
  }
  return errors;
};

// IDs a set of requirements defines (main specs and ADDED/MODIFIED deltas).
export const definedIds = (requirements) =>
  requirements
    .filter((req) => BEHAVIOR_SECTIONS.has(req.section) && req.id)
    .map((req) => req.id);

export const removedIds = (requirements) =>
  requirements
    .filter((req) => req.section === 'removed' && req.id)
    .map((req) => req.id);

// main: [{ file, requirements }] from openspec/specs.
// changes: [{ name, proposal (text or null), specs: [{ file, requirements }] }].
export const checkIds = (main, changes) => {
  const errors = [];
  const mainIds = new Map();
  for (const { file, requirements } of main) {
    for (const req of requirements) {
      if (!req.id) continue;
      if (mainIds.has(req.id)) {
        errors.push(
          `${file}:${req.line} duplicate ID ${req.id} (also in ${mainIds.get(req.id)})`,
        );
      } else {
        mainIds.set(req.id, `${file}:${req.line}`);
      }
    }
  }
  const addedIds = new Map();
  for (const change of changes) {
    for (const { file, requirements } of change.specs) {
      for (const req of requirements) {
        if (!req.id) continue;
        const where = `${file}:${req.line}`;
        if (req.section === 'added') {
          if (mainIds.has(req.id)) {
            errors.push(
              `${where} ADDED ${req.id} already exists in ${mainIds.get(req.id)}`,
            );
          } else if (addedIds.has(req.id)) {
            errors.push(
              `${where} duplicate ID ${req.id} (also added in ${addedIds.get(req.id)})`,
            );
          } else {
            addedIds.set(req.id, where);
          }
        }
      }
    }
  }
  return errors;
};

export const checkChange = (change) => {
  const errors = [];
  const behavior = change.specs.flatMap(({ requirements }) =>
    requirements.filter(
      (req) => req.section === 'added' || req.section === 'modified',
    ),
  );
  if (behavior.length > MAX_REQUIREMENTS_PER_CHANGE) {
    errors.push(
      `change ${change.name}: ${behavior.length} requirements (max ${MAX_REQUIREMENTS_PER_CHANGE}); split it by user-visible outcome`,
    );
  }
  if (change.proposal !== null) {
    for (const heading of ['Out of scope', 'Unchanged behavior']) {
      const pattern = new RegExp(`^##\\s+${heading}\\s*$`, 'im');
      if (!pattern.test(change.proposal)) {
        errors.push(
          `change ${change.name}: proposal.md has no "## ${heading}" section`,
        );
      }
    }
  }
  // design.md is optional (Full tier only); when present it must be readable at
  // a glance: a decision table and at least one Mermaid diagram.
  if (change.design !== undefined && change.design !== null) {
    errors.push(...checkDesign(change.name, change.design));
  }
  return errors;
};

const GLANCE_HEADING = /^##\s+Design at a glance\s*$/im;
const GLANCE_TABLE = /^\|\s*Topic\s*\|\s*Choice\s*\|\s*Rejected\s*\|/im;
const MERMAID_BLOCK = /^```mermaid\s*$/m;

export const checkDesign = (name, design) => {
  const errors = [];
  const text = stripComments(design);
  if (!GLANCE_HEADING.test(text)) {
    errors.push(
      `change ${name}: design.md has no "## Design at a glance" section`,
    );
  }
  if (!GLANCE_TABLE.test(text)) {
    errors.push(
      `change ${name}: design.md has no "| Topic | Choice | Rejected |" table`,
    );
  }
  if (!MERMAID_BLOCK.test(text)) {
    errors.push(
      `change ${name}: design.md has no Mermaid diagram (\`\`\`mermaid block)`,
    );
  }
  return errors;
};

// IDs that no test file cites. `testFiles` is [{ file, text }].
export const uncoveredIds = (ids, testFiles) =>
  [...new Set(ids)].sort().filter((id) => {
    const pattern = new RegExp(`(?<![\\w-])${id}(?![\\w])`);
    return !testFiles.some(({ text }) => pattern.test(text));
  });
