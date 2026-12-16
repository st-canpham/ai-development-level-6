// Used by .github/workflows/labels.yml: prints the type label for the PR title
// in PR_TITLE, or nothing when the title has no known type or the PR already
// has a type label (PR_LABELS, a JSON array of names), so a label set by hand
// is never overwritten.
import { hasTypeLabel, typeLabelFromTitle } from './lib.mjs';

const labels = JSON.parse(process.env.PR_LABELS || '[]');
const label = hasTypeLabel(labels)
  ? null
  : typeLabelFromTitle(process.env.PR_TITLE);
if (label) process.stdout.write(label);
