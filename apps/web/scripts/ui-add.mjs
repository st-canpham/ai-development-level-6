// Adds shadcn/ui components, then fixes what the CLI gets wrong for this repo.
// Usage: pnpm --filter @travel/web ui:add <component...>
//
// shadcn 4.23 resolves the custom `utils` alias (@shared/utils/cn) to a bare
// `"cn"` import, so the import is rewritten here; prettier then applies the
// team style (single quotes, semicolons) to the generated files.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SHADCN_VERSION = '4.23.0';
const UI_DIR = 'src/shared/components/ui';
const components = process.argv.slice(2);

if (components.length === 0) {
  process.stderr.write(
    'Usage: pnpm --filter @travel/web ui:add <component...>\n',
  );
  process.exit(1);
}

execFileSync(
  'pnpm',
  ['dlx', `shadcn@${SHADCN_VERSION}`, 'add', ...components, '--yes'],
  { stdio: 'inherit' },
);

for (const file of readdirSync(UI_DIR)) {
  const path = join(UI_DIR, file);
  const source = readFileSync(path, 'utf8');
  const fixed = source.replace(/from ["']cn["']/g, "from '@shared/utils/cn'");
  if (fixed !== source) {
    writeFileSync(path, fixed);
  }
}

execFileSync('pnpm', ['exec', 'prettier', '--write', UI_DIR], {
  stdio: 'inherit',
});
