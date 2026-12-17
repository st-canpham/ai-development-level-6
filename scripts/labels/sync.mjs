// Makes the repo's GitHub labels match .github/labels.json.
//   pnpm labels:sync            dry run: prints what would change
//   pnpm labels:sync --apply    applies it (needs gh with write access)
// Labels not in the file are left alone unless listed under "remove".
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, ghArgs, planSync, validateConfig } from './lib.mjs';

const CONFIG = fileURLToPath(
  new URL('../../.github/labels.json', import.meta.url),
);
const apply = process.argv.includes('--apply');
const out = (line) => process.stdout.write(`${line}\n`);

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8' });

const config = JSON.parse(readFileSync(CONFIG, 'utf8'));
const errors = validateConfig(config);
if (errors.length > 0) {
  process.stderr.write(
    `.github/labels.json is invalid:\n- ${errors.join('\n- ')}\n`,
  );
  process.exit(1);
}

const repo = gh([
  'repo',
  'view',
  '--json',
  'nameWithOwner',
  '--jq',
  '.nameWithOwner',
]).trim();
const current = JSON.parse(
  gh([
    'label',
    'list',
    '--repo',
    repo,
    '--limit',
    '500',
    '--json',
    'name,color,description',
  ]),
);
const actions = planSync(config, current);

if (actions.length === 0) {
  out(`labels: ${repo} already matches .github/labels.json`);
  process.exit(0);
}

out(
  `labels: ${actions.length} change(s) for ${repo}${apply ? '' : ' (dry run)'}`,
);
for (const action of actions) {
  out(`  ${describe(action)}`);
  if (apply) gh(ghArgs(action, repo));
}
if (!apply) out('Run again with --apply to make these changes.');
