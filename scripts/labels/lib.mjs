// Pure helpers for the GitHub labels kept as code in .github/labels.json.
// GitHub compares label names case-insensitively, so every lookup does too.

const COLOR_PATTERN = /^[0-9a-f]{6}$/;
const MAX_DESCRIPTION = 100; // GitHub rejects longer label descriptions.

const key = (name) => name.toLowerCase();
const isName = (value) => typeof value === 'string' && value.trim() !== '';

/** Returns a list of problems in the labels file; empty when it is valid. */
export function validateConfig(config) {
  const errors = [];
  const labels = Array.isArray(config?.labels) ? config.labels : null;
  const remove = config?.remove ?? [];
  if (!labels) return ['"labels" must be an array'];
  if (!Array.isArray(remove)) errors.push('"remove" must be an array');

  const seen = new Map();
  const claim = (name, owner) => {
    const k = key(name);
    if (seen.has(k))
      errors.push(`"${name}" is used by ${seen.get(k)} and ${owner}`);
    else seen.set(k, owner);
  };

  for (const label of labels) {
    const name = typeof label?.name === 'string' ? label.name.trim() : '';
    if (!name) {
      errors.push('a label has no name');
      continue;
    }
    if (name !== label.name)
      errors.push(`"${label.name}": name has surrounding spaces`);
    if (!COLOR_PATTERN.test(label.color ?? '')) {
      errors.push(`"${name}": color must be 6 lowercase hex digits without #`);
    }
    if (typeof label.description !== 'string' || !label.description) {
      errors.push(`"${name}": description is required`);
    } else if (label.description.length > MAX_DESCRIPTION) {
      errors.push(
        `"${name}": description is longer than ${MAX_DESCRIPTION} characters`,
      );
    }
    claim(name, `label "${name}"`);
    const aliases = label.aliases ?? [];
    if (!Array.isArray(aliases)) {
      errors.push(`"${name}": aliases must be an array`);
      continue;
    }
    for (const alias of aliases) {
      if (isName(alias)) claim(alias, `an alias of "${name}"`);
      else errors.push(`"${name}": every alias must be a non-empty string`);
    }
  }
  if (Array.isArray(remove)) {
    for (const name of remove) {
      if (isName(name)) claim(name, '"remove"');
      else errors.push('every "remove" entry must be a non-empty string');
    }
  }
  return errors;
}

/**
 * Compares the wanted labels with the repo's current ones and returns the
 * actions that make them match. Labels that are neither wanted, aliased nor
 * listed in "remove" are left alone.
 */
export function planSync(config, current) {
  const byName = new Map(current.map((label) => [key(label.name), label]));
  const actions = [];

  for (const wanted of config.labels) {
    const existing = byName.get(key(wanted.name));
    const alias = existing
      ? undefined
      : (wanted.aliases ?? []).map((a) => byName.get(key(a))).find(Boolean);
    const found = existing ?? alias;
    const fields = {
      name: wanted.name,
      color: wanted.color,
      description: wanted.description,
    };

    if (!found) {
      actions.push({ op: 'create', ...fields });
    } else if (
      found.name !== wanted.name ||
      found.color.toLowerCase() !== wanted.color ||
      (found.description ?? '') !== wanted.description
    ) {
      // Renaming keeps the label on every issue and PR that already has it.
      actions.push({ op: 'update', from: found.name, ...fields });
    }
  }

  for (const name of config.remove ?? []) {
    const found = byName.get(key(name));
    if (found) actions.push({ op: 'delete', name: found.name });
  }
  return actions;
}

/** gh arguments for one action. */
export function ghArgs(action, repo) {
  const target = ['--repo', repo];
  switch (action.op) {
    case 'create':
      return [
        'label',
        'create',
        action.name,
        '--color',
        action.color,
        '--description',
        action.description,
        ...target,
      ];
    case 'update':
      return [
        'label',
        'edit',
        action.from,
        '--name',
        action.name,
        '--color',
        action.color,
        '--description',
        action.description,
        ...target,
      ];
    case 'delete':
      return ['label', 'delete', action.name, '--yes', ...target];
    default:
      throw new Error(`unknown action ${action.op}`);
  }
}

/** One line per action, for the dry-run output. */
export function describe(action) {
  switch (action.op) {
    case 'create':
      return `create  "${action.name}"`;
    case 'update':
      return action.from === action.name
        ? `update  "${action.name}" (color/description)`
        : `rename  "${action.from}" -> "${action.name}"`;
    case 'delete':
      return `delete  "${action.name}"`;
    default:
      throw new Error(`unknown action ${action.op}`);
  }
}
