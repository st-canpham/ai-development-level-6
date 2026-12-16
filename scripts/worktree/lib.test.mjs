import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  databaseOf,
  dirNameFor,
  isWorktreeDb,
  parseEnv,
  parseWorktreeList,
  pickFreeSlot,
  slotConfig,
  upsertEnv,
  withDatabase,
} from './lib.mjs';

describe('slotConfig', () => {
  it('keeps the main checkout on the default ports and database', () => {
    assert.deepEqual(slotConfig(0), {
      slot: 0,
      webPort: 3000,
      apiPort: 3001,
      dbName: 'travel',
    });
  });

  it('shifts ports by 10 per slot and suffixes the database', () => {
    assert.deepEqual(slotConfig(2), {
      slot: 2,
      webPort: 3020,
      apiPort: 3021,
      dbName: 'travel_wt2',
    });
  });
});

describe('pickFreeSlot', () => {
  it('returns the lowest free slot above 0', () => {
    assert.equal(pickFreeSlot([]), 1);
    assert.equal(pickFreeSlot([1, 3]), 2);
  });

  it('throws when every slot is taken', () => {
    assert.throws(() => pickFreeSlot([1, 2], 2), /All 2 worktree slots/);
  });
});

describe('dirNameFor', () => {
  it('turns a branch name into a folder name', () => {
    assert.equal(dirNameFor('feat/check-in'), 'feat-check-in');
    assert.equal(dirNameFor(' fix//route order '), 'fix-route-order');
  });

  it('rejects names that would escape or hide the folder', () => {
    assert.throws(() => dirNameFor('///'), /Invalid worktree name/);
    assert.throws(() => dirNameFor('..'), /Invalid worktree name/);
  });
});

describe('env files', () => {
  it('parses keys and strips quotes, ignoring comments', () => {
    assert.deepEqual(parseEnv('# c\nA=1\nB="two"\n\nC=\n'), {
      A: '1',
      B: 'two',
      C: '',
    });
  });

  it('replaces existing keys in place and appends missing ones', () => {
    const before = '# api\nPORT=3001\nSECRET=keep\n';
    assert.equal(
      upsertEnv(before, { PORT: '3011', CORS_ORIGIN: 'http://localhost:3010' }),
      '# api\nPORT=3011\nSECRET=keep\nCORS_ORIGIN=http://localhost:3010\n',
    );
  });
});

describe('database urls', () => {
  const url = 'postgres://travel:travel@localhost:5432/travel';

  it('swaps only the database name', () => {
    assert.equal(
      withDatabase(url, 'travel_wt1'),
      'postgres://travel:travel@localhost:5432/travel_wt1',
    );
    assert.equal(databaseOf(url), 'travel');
  });

  it('only marks databases created for worktrees as droppable', () => {
    assert.equal(isWorktreeDb('travel_wt3'), true);
    assert.equal(isWorktreeDb('travel'), false);
    assert.equal(isWorktreeDb('travel_wt0'), false);
    assert.equal(isWorktreeDb('travel_wt1; drop'), false);
  });
});

describe('parseWorktreeList', () => {
  it('reads paths and branches from git porcelain output', () => {
    const porcelain = [
      'worktree /repo',
      'HEAD abc',
      'branch refs/heads/main',
      '',
      'worktree /repo/.claude/worktrees/feat-x',
      'HEAD def',
      'branch refs/heads/feat/x',
      '',
      'worktree /repo/.claude/worktrees/tmp',
      'HEAD 123',
      'detached',
      '',
    ].join('\n');
    assert.deepEqual(parseWorktreeList(porcelain), [
      { path: '/repo', branch: 'main', detached: false },
      {
        path: '/repo/.claude/worktrees/feat-x',
        branch: 'feat/x',
        detached: false,
      },
      { path: '/repo/.claude/worktrees/tmp', branch: null, detached: true },
    ]);
  });
});
