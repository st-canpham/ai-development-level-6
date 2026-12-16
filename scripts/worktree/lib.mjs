// Pure helpers for scripts/worktree.mjs (no I/O, tested with `node --test`).

export const WORKTREES_DIR = '.claude/worktrees';
export const SLOT_FILE = '.worktree.env';
export const MAX_SLOT = 9;

// Slot 0 is the main checkout (web :3000, api :3001, database `travel`).
export const slotConfig = (slot, baseDb = 'travel') => ({
  slot,
  webPort: 3000 + slot * 10,
  apiPort: 3001 + slot * 10,
  dbName: slot === 0 ? baseDb : `${baseDb}_wt${slot}`,
});

export const pickFreeSlot = (usedSlots, max = MAX_SLOT) => {
  for (let slot = 1; slot <= max; slot += 1) {
    if (!usedSlots.includes(slot)) {
      return slot;
    }
  }
  throw new Error(
    `All ${max} worktree slots are in use. Remove one with \`pnpm wt:remove <name>\`.`,
  );
};

// `feat/check-in` -> `feat-check-in` (folder name under .claude/worktrees).
export const dirNameFor = (branch) => {
  const name = branch
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!name || name.startsWith('.')) {
    throw new Error(`Invalid worktree name: "${branch}"`);
  }
  return name;
};

export const parseEnv = (text) => {
  const entries = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (match) {
      entries[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return entries;
};

// Replace keys in place (keeping comments and order), append missing ones.
export const upsertEnv = (text, updates) => {
  const pending = new Map(Object.entries(updates));
  const lines = text.split(/\r?\n/).map((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (match && pending.has(match[1])) {
      const value = pending.get(match[1]);
      pending.delete(match[1]);
      return `${match[1]}=${value}`;
    }
    return line;
  });
  while (lines.length > 0 && lines.at(-1) === '') {
    lines.pop();
  }
  for (const [key, value] of pending) {
    lines.push(`${key}=${value}`);
  }
  return `${lines.join('\n')}\n`;
};

export const withDatabase = (url, dbName) => {
  const parsed = new URL(url);
  parsed.pathname = `/${dbName}`;
  return parsed.toString();
};

export const databaseOf = (url) =>
  decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));

// Only names we create ourselves may ever be dropped.
export const isWorktreeDb = (name, baseDb = 'travel') =>
  new RegExp(`^${baseDb}_wt[1-9]$`).test(name);

export const parseWorktreeList = (porcelain) =>
  porcelain
    .split(/\n\n+/)
    .filter((block) => block.trim())
    .map((block) => {
      const entry = { path: '', branch: null, detached: false };
      for (const line of block.split('\n')) {
        if (line.startsWith('worktree ')) {
          entry.path = line.slice('worktree '.length);
        } else if (line.startsWith('branch ')) {
          entry.branch = line
            .slice('branch '.length)
            .replace('refs/heads/', '');
        } else if (line === 'detached') {
          entry.detached = true;
        }
      }
      return entry;
    });
