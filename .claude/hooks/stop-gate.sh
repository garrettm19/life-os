#!/usr/bin/env bash
# Claude Code Stop hook: a quick check whenever files have changed.
#   exit 0 -> Claude may finish the turn
#   exit 2 -> Claude is sent back to work, with stderr as the reason
#
# Runs in whichever checkout the session is in (main or a `claude -w` worktree)
# and skips entirely when nothing has changed, so plan mode and plain questions
# cost nothing. This is a fast subset; `npm run verify` is still the real gate.
# Written for the bash 3.2 that ships with macOS.

input=$(cat)
dir=$(printf '%s' "$input" | jq -r '.cwd // empty')
cd "${dir:-.}" 2>/dev/null || exit 0
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0

[ -z "$(git status --porcelain)" ] && exit 0

if [ ! -x node_modules/.bin/tsc ]; then
  echo "Dependencies aren't installed in this checkout. Run npm ci, then continue." >&2
  exit 2
fi

# Changed files that still exist: staged, unstaged and untracked.
files=()
code=()
while IFS= read -r f; do
  [ -f "$f" ] || continue
  files+=("$f")
  case "$f" in
    *.ts | *.tsx | *.js | *.jsx | *.cjs | *.mjs) code+=("$f") ;;
  esac
done < <({ git diff --name-only HEAD; git ls-files --others --exclude-standard; } | sort -u)

# Deleted files can break imports too.
deleted=$(git diff --name-only --diff-filter=D HEAD)

failed=0

# Run one check, keeping only the last 200 lines of its output so a large
# failure doesn't flood Claude's context. pipefail keeps the check's exit code.
check() {
  echo "== $1" >&2
  shift
  (
    set -o pipefail
    "$@" 2>&1 | tail -n 200
  ) >&2
}

if [ ${#code[@]} -gt 0 ] || [ -n "$deleted" ]; then
  check "typecheck" node_modules/.bin/tsc --noEmit || failed=1

  if [ ${#code[@]} -gt 0 ]; then
    check "eslint (changed files)" \
      node_modules/.bin/eslint --max-warnings 0 --no-warn-ignored "${code[@]}" || failed=1
  fi

  # --bail stops at the first failing test file: faster feedback, shorter output.
  check "jest (tests related to the changes)" \
    node_modules/.bin/jest --ci --onlyChanged --passWithNoTests --bail || failed=1
fi

if [ ${#files[@]} -gt 0 ]; then
  check "prettier (changed files)" \
    node_modules/.bin/prettier --check --ignore-unknown --log-level warn "${files[@]}" || failed=1
fi

if [ "$failed" -ne 0 ]; then
  echo "Quick check failed. Fix the cause (never weaken a test), then finish. Run npm run verify before calling the change done." >&2
  exit 2
fi
exit 0
