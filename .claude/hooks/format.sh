#!/usr/bin/env bash
# Claude Code PostToolUse hook for Edit|Write: format the edited file with the
# project's Prettier, so `format:check` never fails on agent edits.
# .prettierignore and .gitignore are respected. A Prettier error (usually a
# syntax error) exits 2 so Claude sees it; the edit itself has already happened.

input=$(cat)
file=$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')
[ -n "$file" ] && [ -f "$file" ] || exit 0

root=$(git -C "$(dirname "$file")" rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0
[ -x node_modules/.bin/prettier ] || exit 0

node_modules/.bin/prettier --write --ignore-unknown --log-level warn "$file" 1>&2 || exit 2
exit 0
