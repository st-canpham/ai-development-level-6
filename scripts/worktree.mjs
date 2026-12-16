#!/usr/bin/env node
// L4 isolation: one task = one git worktree = one branch = one agent session.
// Each worktree gets its own slot: web/api ports, a PostGIS database and env files.
//
//   pnpm wt:new <branch> [--base <ref>]   create .claude/worktrees/<name> and set it up
//   pnpm wt:setup                         set up the current worktree (e.g. one made by `claude -w`)
//   pnpm wt:list                          worktrees with their slot, ports and database
//   pnpm wt:remove <name> [--force] [--keep-db]
//   pnpm wt:prune                         forget deleted worktrees, drop their databases
//
// Runs without dependencies installed; `pg` is loaded from packages/db after install.
// Env values are copied and edited but never printed.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import {
  databaseOf,
  dirNameFor,
  isWorktreeDb,
  parseEnv,
  parseWorktreeList,
  pickFreeSlot,
  SLOT_FILE,
  slotConfig,
  upsertEnv,
  withDatabase,
  WORKTREES_DIR,
} from './worktree/lib.mjs';

const DEFAULT_DB_URL = 'postgres://travel:travel@localhost:5432/travel';
const API_ENV = 'apps/api/.env';
const WEB_ENV = 'apps/web/.env.local';

const log = (message = '') => process.stdout.write(`${message}\n`);

const git = (args, cwd = process.cwd()) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const run = (cmd, args, { cwd, env } = {}) => {
  log(`$ ${cmd} ${args.join(' ')}`);
  const result = spawnSync(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    throw new Error(`\`${cmd} ${args.join(' ')}\` failed in ${cwd}`);
  }
};

const worktrees = () =>
  parseWorktreeList(git(['worktree', 'list', '--porcelain']));

const mainRoot = () => worktrees()[0].path;

const isListening = (port, host) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (inUse) => {
      socket.destroy();
      resolve(inUse);
    };
    socket.setTimeout(300, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });

const portsBusy = async ({ webPort, apiPort }) => {
  const checks = [webPort, apiPort].flatMap((port) => [
    isListening(port, '127.0.0.1'),
    isListening(port, '::1'),
  ]);
  return (await Promise.all(checks)).some(Boolean);
};

// Lowest slot not used by another worktree and whose ports nothing else holds.
const allocateSlot = async (usedSlots, baseDb) => {
  const skipped = [...usedSlots];
  for (;;) {
    const slot = pickFreeSlot(skipped);
    if (!(await portsBusy(slotConfig(slot, baseDb)))) {
      return slot;
    }
    log(`  slot ${slot}: ports already in use by another program, skipping`);
    skipped.push(slot);
  }
};

const readSlot = (root) => {
  const file = path.join(root, SLOT_FILE);
  if (!existsSync(file)) {
    return null;
  }
  const env = parseEnv(readFileSync(file, 'utf8'));
  return { slot: Number(env.WT_SLOT), dbName: env.DB_NAME };
};

// Admin connection: the main checkout's DATABASE_URL (or the example's).
const adminUrl = (main) => {
  for (const file of [API_ENV, `${API_ENV}.example`]) {
    const full = path.join(main, file);
    if (existsSync(full)) {
      const url = parseEnv(readFileSync(full, 'utf8')).DATABASE_URL;
      if (url) {
        return url;
      }
    }
  }
  return DEFAULT_DB_URL;
};

const withPg = async (root, url, fn) => {
  const requireFromDb = createRequire(
    path.join(root, 'packages/db/package.json'),
  );
  const { Client } = requireFromDb('pg');
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: 3000,
  });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Cannot reach PostgreSQL (${error.message}). Start it with \`pnpm services:up\`.`,
    );
  }
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
};

const dropDb = (client, dbName, baseDb) => {
  if (!isWorktreeDb(dbName, baseDb)) {
    throw new Error(`Refusing to drop "${dbName}": not a worktree database.`);
  }
  return client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
};

// Copy an env file from the main checkout (or the example) and set the slot values.
const prepareEnvFile = (root, main, file, updates) => {
  const target = path.join(root, file);
  if (!existsSync(target)) {
    const fromMain = path.join(main, file);
    const source = existsSync(fromMain)
      ? fromMain
      : path.join(root, `${path.dirname(file)}/.env.example`);
    copyFileSync(source, target);
    log(
      `  ${file} <- ${source === fromMain ? 'main checkout' : '.env.example'}`,
    );
  }
  writeFileSync(target, upsertEnv(readFileSync(target, 'utf8'), updates));
  log(`  ${file}: set ${Object.keys(updates).join(', ')}`);
};

const setup = async (root = git(['rev-parse', '--show-toplevel'])) => {
  const main = mainRoot();
  if (path.resolve(root) === path.resolve(main)) {
    throw new Error(
      'This is the main checkout (slot 0). Run `pnpm wt:setup` inside a worktree.',
    );
  }

  const baseUrl = adminUrl(main);
  const baseDb = databaseOf(baseUrl);
  const existing = readSlot(root);
  const usedSlots = worktrees()
    .filter((wt) => path.resolve(wt.path) !== path.resolve(root))
    .map((wt) => readSlot(wt.path)?.slot)
    .filter(Number.isInteger);
  const slot = existing?.slot ?? (await allocateSlot(usedSlots, baseDb));
  if (usedSlots.includes(slot)) {
    throw new Error(`Slot ${slot} is already used by another worktree.`);
  }
  const config = slotConfig(slot, baseDb);
  const dbUrl = withDatabase(baseUrl, config.dbName);

  log(`Worktree ${root}`);
  log(
    `  slot ${slot}: web :${config.webPort}, api :${config.apiPort}, db ${config.dbName}`,
  );
  writeFileSync(
    path.join(root, SLOT_FILE),
    [
      '# Generated by `pnpm wt:setup`. Do not commit.',
      `WT_SLOT=${slot}`,
      `WEB_PORT=${config.webPort}`,
      `API_PORT=${config.apiPort}`,
      `DB_NAME=${config.dbName}`,
      '',
    ].join('\n'),
  );

  prepareEnvFile(root, main, API_ENV, {
    PORT: String(config.apiPort),
    CORS_ORIGIN: `http://localhost:${config.webPort}`,
    DATABASE_URL: dbUrl,
  });
  prepareEnvFile(root, main, WEB_ENV, {
    NEXT_PUBLIC_API_BASE_URL: `http://localhost:${config.apiPort}`,
  });

  run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], {
    cwd: root,
  });

  await withPg(root, baseUrl, async (client) => {
    if (!existing) {
      // A fresh slot never inherits data left by an older worktree.
      await dropDb(client, config.dbName, baseDb);
    }
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [config.dbName],
    );
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE "${config.dbName}"`);
      log(`  created database ${config.dbName}`);
    }
  });
  run('pnpm', ['--filter', '@travel/db', 'db:migrate'], {
    cwd: root,
    env: { DATABASE_URL: dbUrl },
  });
  run('pnpm', ['turbo', 'run', 'build', '--filter=./packages/*'], {
    cwd: root,
  });

  log('');
  log(`Ready. In ${root}:`);
  log(
    `  pnpm dev   -> web http://localhost:${config.webPort}, api http://localhost:${config.apiPort}/docs`,
  );
};

const create = async (branch, base = 'main') => {
  const main = mainRoot();
  const dir = path.join(main, WORKTREES_DIR, dirNameFor(branch));
  if (existsSync(dir)) {
    throw new Error(`${dir} already exists.`);
  }
  const branchExists =
    spawnSync('git', [
      'show-ref',
      '--verify',
      '--quiet',
      `refs/heads/${branch}`,
    ]).status === 0;
  if (branchExists) {
    run('git', ['worktree', 'add', dir, branch], { cwd: main });
  } else {
    run('git', ['worktree', 'add', '-b', branch, dir, base], { cwd: main });
  }
  await setup(dir);
  log(`  cd ${path.relative(process.cwd(), dir) || '.'} && claude`);
};

const list = () => {
  const rows = worktrees().map((wt, index) => {
    const slot = index === 0 ? { slot: 0 } : readSlot(wt.path);
    const config = slot ? slotConfig(slot.slot) : null;
    return [
      index === 0 ? '(main)' : path.basename(wt.path),
      wt.branch ?? (wt.detached ? '(detached)' : '?'),
      config ? String(config.slot) : '-',
      config ? `:${config.webPort}` : '-',
      config ? `:${config.apiPort}` : '-',
      slot?.dbName ?? (index === 0 ? '(.env)' : 'not set up'),
    ];
  });
  const header = ['worktree', 'branch', 'slot', 'web', 'api', 'database'];
  const widths = header.map((title, col) =>
    Math.max(title.length, ...rows.map((row) => row[col].length)),
  );
  for (const row of [header, ...rows]) {
    log(row.map((cell, col) => cell.padEnd(widths[col])).join('  '));
  }
};

const findWorktree = (name) => {
  const all = worktrees();
  const match = all
    .slice(1)
    .find(
      (wt) =>
        path.basename(wt.path) === name ||
        wt.branch === name ||
        path.resolve(wt.path) === path.resolve(name),
    );
  if (!match) {
    throw new Error(`No worktree named "${name}". See \`pnpm wt:list\`.`);
  }
  return match;
};

const remove = async (name, { force, keepDb }) => {
  const main = mainRoot();
  const wt = findWorktree(name);
  const slot = readSlot(wt.path);
  run('git', ['worktree', 'remove', ...(force ? ['--force'] : []), wt.path], {
    cwd: main,
  });
  if (slot?.dbName && !keepDb) {
    const url = adminUrl(main);
    await withPg(main, url, (client) =>
      dropDb(client, slot.dbName, databaseOf(url)),
    );
    log(`  dropped database ${slot.dbName}`);
  }
  if (wt.branch) {
    log(
      `Branch ${wt.branch} kept. Delete it after merge: git branch -d ${wt.branch}`,
    );
  }
};

const prune = async () => {
  const main = mainRoot();
  run('git', ['worktree', 'prune', '--verbose'], { cwd: main });
  const inUse = worktrees()
    .map((wt) => readSlot(wt.path)?.dbName)
    .filter(Boolean);
  const url = adminUrl(main);
  const baseDb = databaseOf(url);
  await withPg(main, url, async (client) => {
    const { rows } = await client.query(
      'SELECT datname FROM pg_database WHERE datname LIKE $1',
      [`${baseDb}\\_wt%`],
    );
    const orphans = rows
      .map((row) => row.datname)
      .filter((db) => isWorktreeDb(db, baseDb) && !inUse.includes(db));
    for (const db of orphans) {
      await dropDb(client, db, baseDb);
      log(`  dropped orphan database ${db}`);
    }
    if (orphans.length === 0) {
      log('  no orphan databases');
    }
  });
};

const main = async () => {
  const [command, ...rest] = process.argv.slice(2);
  const flags = new Set(rest.filter((arg) => arg.startsWith('--')));
  const args = rest.filter(
    (arg, i) => !arg.startsWith('--') && rest[i - 1] !== '--base',
  );
  const baseIndex = rest.indexOf('--base');
  const base = baseIndex >= 0 ? rest[baseIndex + 1] : undefined;

  switch (command) {
    case 'new':
      if (!args[0]) {
        throw new Error('Usage: pnpm wt:new <branch> [--base <ref>]');
      }
      return create(args[0], base);
    case 'setup':
      return setup(args[0] ? path.resolve(args[0]) : undefined);
    case 'list':
      return list();
    case 'remove':
      if (!args[0]) {
        throw new Error('Usage: pnpm wt:remove <name> [--force] [--keep-db]');
      }
      return remove(args[0], {
        force: flags.has('--force'),
        keepDb: flags.has('--keep-db'),
      });
    case 'prune':
      return prune();
    default:
      throw new Error('Usage: worktree.mjs <new|setup|list|remove|prune>');
  }
};

main().catch((error) => {
  process.stderr.write(`wt: ${error.message}\n`);
  process.exitCode = 1;
});
