#!/usr/bin/env node
// L6 spec rules on top of `openspec validate --strict` (run both with
// `pnpm spec:check`). Rules: openspec/config.yaml and CLAUDE.md "Spec + TDD".
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import {
  checkChange,
  checkIds,
  checkRequirements,
  definedIds,
  parseSpec,
  removedIds,
  uncoveredIds,
} from './lib.mjs';

const root = process.cwd();
const OPENSPEC = 'openspec';
// Only product code carries requirements. scripts/ is left out on purpose:
// the checker's own fixtures cite sample IDs that must not count as coverage.
const TEST_ROOTS = ['apps', 'packages'];
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.next',
  '.turbo',
  'coverage',
  '.stryker-tmp',
]);
const TEST_FILE = /\.(test|spec|e2e-spec)\.(ts|tsx|mts|cts|js|mjs)$/;

const walk = (dir, accept) => {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, accept));
    } else if (accept(full)) {
      out.push(full);
    }
  }
  return out;
};

const rel = (file) => path.relative(root, file);
const isSpecFile = (file) => path.basename(file) === 'spec.md';
const loadSpecs = (dir) =>
  walk(dir, isSpecFile).map((file) => ({
    file: rel(file),
    requirements: parseSpec(readFileSync(file, 'utf8')),
  }));

const main = loadSpecs(path.join(OPENSPEC, 'specs'));

const changesDir = path.join(OPENSPEC, 'changes');
const changes = existsSync(changesDir)
  ? readdirSync(changesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== 'archive')
      .map(({ name }) => {
        const dir = path.join(changesDir, name);
        const proposalPath = path.join(dir, 'proposal.md');
        const designPath = path.join(dir, 'design.md');
        return {
          name,
          proposal: existsSync(proposalPath)
            ? readFileSync(proposalPath, 'utf8')
            : null,
          design: existsSync(designPath)
            ? readFileSync(designPath, 'utf8')
            : null,
          specs: loadSpecs(path.join(dir, 'specs')),
        };
      })
  : [];

const errors = [];
for (const { file, requirements } of [
  ...main,
  ...changes.flatMap((change) => change.specs),
]) {
  errors.push(...checkRequirements(file, requirements));
}
errors.push(...checkIds(main, changes));
for (const change of changes) {
  errors.push(...checkChange(change));
}

// Every ID that is (or will be, once the active changes are archived) part of
// the specs must be cited by a test.
const removed = new Set(
  changes.flatMap((change) =>
    change.specs.flatMap(({ requirements }) => removedIds(requirements)),
  ),
);
const ids = [
  ...main.flatMap(({ requirements }) => definedIds(requirements)),
  ...changes.flatMap((change) =>
    change.specs.flatMap(({ requirements }) => definedIds(requirements)),
  ),
].filter((id) => !removed.has(id));

const testFiles = TEST_ROOTS.flatMap((dir) =>
  walk(dir, (file) => TEST_FILE.test(file)),
).map((file) => ({ file: rel(file), text: readFileSync(file, 'utf8') }));

for (const id of uncoveredIds(ids, testFiles)) {
  errors.push(`${id} is not cited by any test (add it to a test title)`);
}

if (errors.length > 0) {
  process.stderr.write(`spec:check found ${errors.length} problem(s):\n`);
  for (const error of errors) {
    process.stderr.write(`  - ${error}\n`);
  }
  process.exit(1);
}

process.stdout.write(
  `spec:check ok: ${new Set(ids).size} requirement ID(s), ${changes.length} active change(s), all cited by tests.\n`,
);
