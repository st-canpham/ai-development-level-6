import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe as group, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { describe, ghArgs, planSync, validateConfig } from './lib.mjs';

const label = (name, extra = {}) => ({
  name,
  color: 'aabbcc',
  description: `${name} label`,
  ...extra,
});

group('validateConfig', () => {
  it('accepts the repo labels file', () => {
    const path = fileURLToPath(
      new URL('../../.github/labels.json', import.meta.url),
    );
    assert.deepEqual(
      validateConfig(JSON.parse(readFileSync(path, 'utf8'))),
      [],
    );
  });

  it('rejects a missing labels array', () => {
    assert.deepEqual(validateConfig({}), ['"labels" must be an array']);
  });

  it('rejects a non-array remove list', () => {
    assert.deepEqual(validateConfig({ labels: [], remove: 'x' }), [
      '"remove" must be an array',
    ]);
  });

  it('rejects bad color, missing description and long description', () => {
    const errors = validateConfig({
      labels: [
        label('a', { color: '#AABBCC' }),
        label('b', { description: '' }),
        label('c', { description: 'x'.repeat(101) }),
        label('d', { description: 'x'.repeat(100) }),
      ],
    });
    assert.deepEqual(errors, [
      '"a": color must be 6 lowercase hex digits without #',
      '"b": description is required',
      '"c": description is longer than 100 characters',
    ]);
  });

  it('rejects names that are empty or padded', () => {
    assert.deepEqual(validateConfig({ labels: [label(''), label(' a')] }), [
      'a label has no name',
      '" a": name has surrounding spaces',
    ]);
  });

  it('rejects aliases that are not an array of non-empty strings', () => {
    const errors = validateConfig({
      labels: [
        label('a', { aliases: 'old-a' }),
        label('b', { aliases: ['old-b', '', 7, ' '] }),
        label('c', { aliases: [] }),
      ],
    });
    assert.deepEqual(errors, [
      '"a": aliases must be an array',
      '"b": every alias must be a non-empty string',
      '"b": every alias must be a non-empty string',
      '"b": every alias must be a non-empty string',
    ]);
  });

  it('rejects remove entries that are not non-empty strings', () => {
    const errors = validateConfig({
      labels: [],
      remove: ['old', null, '', ' ', 3],
    });
    assert.deepEqual(errors, [
      'every "remove" entry must be a non-empty string',
      'every "remove" entry must be a non-empty string',
      'every "remove" entry must be a non-empty string',
      'every "remove" entry must be a non-empty string',
    ]);
  });

  it('rejects the same name twice, case-insensitively, across labels, aliases and remove', () => {
    const errors = validateConfig({
      labels: [label('Bug'), label('type: bug', { aliases: ['bug'] })],
      remove: ['TYPE: BUG'],
    });
    assert.deepEqual(errors, [
      '"bug" is used by label "Bug" and an alias of "type: bug"',
      '"TYPE: BUG" is used by label "type: bug" and "remove"',
    ]);
  });
});

group('planSync', () => {
  it('creates a missing label', () => {
    assert.deepEqual(planSync({ labels: [label('a')] }, []), [
      { op: 'create', name: 'a', color: 'aabbcc', description: 'a label' },
    ]);
  });

  it('does nothing when the label already matches, ignoring color case', () => {
    const current = [label('a', { color: 'AABBCC' })];
    assert.deepEqual(planSync({ labels: [label('a')] }, current), []);
  });

  it('updates color, description or name case of an existing label', () => {
    const wanted = { labels: [label('a'), label('b'), label('C')] };
    const current = [
      label('a', { color: '000000' }),
      label('b', { description: null }),
      label('c'),
    ];
    assert.deepEqual(
      planSync(wanted, current).map((a) => [a.op, a.from, a.name]),
      [
        ['update', 'a', 'a'],
        ['update', 'b', 'b'],
        ['update', 'c', 'C'],
      ],
    );
  });

  it('renames the first alias found instead of creating a new label', () => {
    const wanted = {
      labels: [label('type: bug', { aliases: ['defect', 'bug'] })],
    };
    assert.deepEqual(planSync(wanted, [label('Bug')]), [
      {
        op: 'update',
        from: 'Bug',
        name: 'type: bug',
        color: 'aabbcc',
        description: 'type: bug label',
      },
    ]);
  });

  it('prefers the label itself over an alias when both exist', () => {
    const wanted = { labels: [label('type: bug', { aliases: ['bug'] })] };
    assert.deepEqual(planSync(wanted, [label('bug'), label('type: bug')]), []);
  });

  it('deletes only listed labels that exist, and leaves unknown labels alone', () => {
    const current = [label('help wanted'), label('custom')];
    assert.deepEqual(
      planSync({ labels: [], remove: ['Help Wanted', 'gone'] }, current),
      [{ op: 'delete', name: 'help wanted' }],
    );
  });
});

group('ghArgs and describe', () => {
  const create = { op: 'create', name: 'a', color: 'aabbcc', description: 'd' };
  const rename = { ...create, op: 'update', from: 'b' };
  const recolor = { ...create, op: 'update', from: 'a' };
  const remove = { op: 'delete', name: 'a' };

  it('builds gh label commands for the repo', () => {
    assert.deepEqual(ghArgs(create, 'o/r'), [
      'label',
      'create',
      'a',
      '--color',
      'aabbcc',
      '--description',
      'd',
      '--repo',
      'o/r',
    ]);
    assert.deepEqual(ghArgs(rename, 'o/r'), [
      'label',
      'edit',
      'b',
      '--name',
      'a',
      '--color',
      'aabbcc',
      '--description',
      'd',
      '--repo',
      'o/r',
    ]);
    assert.deepEqual(ghArgs(remove, 'o/r'), [
      'label',
      'delete',
      'a',
      '--yes',
      '--repo',
      'o/r',
    ]);
  });

  it('describes each action on one line', () => {
    assert.equal(describe(create), 'create  "a"');
    assert.equal(describe(rename), 'rename  "b" -> "a"');
    assert.equal(describe(recolor), 'update  "a" (color/description)');
    assert.equal(describe(remove), 'delete  "a"');
  });

  it('throws on an unknown action', () => {
    assert.throws(() => ghArgs({ op: 'x' }, 'o/r'), /unknown action x/);
    assert.throws(() => describe({ op: 'x' }), /unknown action x/);
  });
});
