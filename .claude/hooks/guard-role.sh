#!/usr/bin/env bash
# PreToolUse guard for the L6 subagents (.claude/agents/), keyed on the
# `agent_type` field Claude Code adds to the hook input inside a subagent.
# The main session (no agent_type) and other agents are not restricted here.
#   test-writer: may edit only test files and openspec/changes/<id>/tasks.md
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
case "$file" in
  "$root"/*) rel="${file#"$root"/}" ;;
  /*) block "cannot edit '$file': it is outside the project." ;;
  *) rel="$file" ;;
esac
case "$rel" in
  *..*) block "cannot edit '$rel': relative paths with .. are not allowed." ;;
esac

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
