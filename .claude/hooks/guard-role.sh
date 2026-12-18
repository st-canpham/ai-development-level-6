#!/usr/bin/env bash
# PreToolUse guard for the L6 subagents (.claude/agents/), keyed on the
# `agent_type` field Claude Code adds to the hook input inside a subagent.
# The main session (no agent_type) and other agents are not restricted here.
#   test-writer: may edit only test files (browser e2e: apps/web/test/e2e/) and
#                openspec/changes/<id>/tasks.md
#   implementer: may not edit test files or openspec/ (except tasks.md)
#   reviewer:    may not edit anything; Bash only for read-only git/gh commands
# Exit 0 = allow, exit 2 = block (stderr is shown to the agent).
set -uo pipefail

command -v jq >/dev/null 2>&1 || {
  echo "Blocked by .claude/hooks/guard-role.sh: jq is not installed, so this call can't be checked. Ask the user to install it: brew install jq" >&2
  exit 2
}

input="$(cat)"
agent="$(jq -r '.agent_type // empty' <<<"$input")"
case "$agent" in
  test-writer | implementer | reviewer) ;;
  *) exit 0 ;;
esac

tool="$(jq -r '.tool_name // empty' <<<"$input")"
block() {
  echo "Blocked by .claude/hooks/guard-role.sh: the $agent subagent $1" >&2
  exit 2
}

if [ "$tool" = "Bash" ]; then
  [ "$agent" = "reviewer" ] || exit 0
  cmd="$(jq -r '.tool_input.command // empty' <<<"$input")"
  # One plain command, no chaining, redirects or substitutions.
  case "$cmd" in
    *[\;\&\|\<\>\`]* | *'$('* | *$'\n'*) block "may run only one read-only git/gh command, without ; & | < > or substitutions." ;;
  esac
  # Options that make a read-only git command write a file or run a program.
  case "$cmd" in
    *--output* | *--ext-diff* | *--textconv*) block "may not use --output, --ext-diff or --textconv." ;;
  esac
  if [[ "$cmd" =~ ^[[:space:]]*git[[:space:]]+(diff|log|show|status)([[:space:]]|$) ]] ||
    [[ "$cmd" =~ ^[[:space:]]*gh[[:space:]]+pr[[:space:]]+(view|diff|checks)([[:space:]]|$) ]]; then
    exit 0
  fi
  block "may run only git diff|log|show|status and gh pr view|diff|checks."
fi

case "$tool" in
  Edit | Write | MultiEdit | NotebookEdit) ;;
  *) exit 0 ;;
esac

[ "$agent" = "reviewer" ] && block "is read-only and cannot edit files."

file="$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' <<<"$input")"
root="${CLAUDE_PROJECT_DIR:-$(jq -r '.cwd // empty' <<<"$input")}"

# Collapse "//" and "/./" so a path can't dodge the patterns below, and
# compare in lower case (macOS file systems ignore case).
normalize() {
  local p="$1" slash=/
  while [[ "$p" == *//* ]]; do p="${p//\/\//$slash}"; done
  while [[ "$p" == */./* ]]; do p="${p//\/.\//$slash}"; done
  while [[ "$p" == ./* ]]; do p="${p#./}"; done
  p="${p%/.}"
  printf '%s' "$p" | tr '[:upper:]' '[:lower:]'
}
case "$file" in
  *..*) block "cannot edit '$file': paths with .. are not allowed." ;;
esac
file_n="$(normalize "$file")"
root_n="$(normalize "$root")"
case "$file_n" in
  "$root_n"/*) rel="${file_n#"$root_n"/}" ;;
  /*) block "cannot edit '$file': it is outside the project." ;;
  *) rel="$file_n" ;;
esac

# An L4 worktree (.claude/worktrees/<slug>/) is a full checkout inside the
# main one, which stays CLAUDE_PROJECT_DIR: check its files by their path in
# that checkout, so the rules below apply there too. Only one level: a nested
# worktree path keeps its .claude/ prefix and is blocked below.
worktree_re='^\.claude/worktrees/[^/]+/(.+)$'
if [[ "$rel" =~ $worktree_re ]]; then
  rel="${BASH_REMATCH[1]}"
fi

# Files that set the rules for tests, mutation, hooks and CI: no subagent edits them.
if [[ "$rel" =~ (^|/)(vitest|stryker|playwright)\.config\. ]] ||
  [[ "$rel" =~ ^(\.claude|\.github|\.agents|\.husky|\.git)/ ]] ||
  [[ "$rel" =~ ^(lefthook\.yml|eslint\.config\.mjs|openspec/config\.yaml)$ ]]; then
  block "may not edit '$rel': it configures tests, mutation, hooks or CI. Ask the main session."
fi

is_test=false
if [[ "$rel" =~ \.(test|spec|e2e-spec)\.(ts|tsx|mts|cts|js|mjs)$ ]] ||
  [[ "$rel" =~ ^(apps|packages)/[^/]+/test/ ]]; then
  is_test=true
fi
is_tasks=false
[[ "$rel" =~ ^openspec/changes/[^/]+/tasks\.md$ ]] && is_tasks=true

case "$agent" in
  test-writer)
    $is_test || $is_tasks ||
      block "may edit only test files and openspec/changes/<id>/tasks.md, not '$rel'. Ask the main session for a stub or spec change."
    ;;
  implementer)
    $is_test && block "may not edit test file '$rel'. If a test is wrong, stop and report it."
    if [[ "$rel" =~ ^openspec/ ]] && ! $is_tasks; then
      block "may not edit the spec ('$rel'). Change the spec first in the main session."
    fi
    ;;
esac
exit 0
