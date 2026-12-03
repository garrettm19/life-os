@AGENTS.md

## Claude Code only

- Use plan mode for anything in `src/domain`, `src/state`, `src/data` or `src/widget`, and for data formats or trading.
- For UI changes, check the screen in the browser preview at iPhone width with the demo loaded, then encode what you checked as a Playwright test in `e2e/`.
- When files have changed, a Stop hook runs a quick check: typecheck, plus ESLint and Prettier on the changed files and Jest on the related tests. It is not the full gate, so still run `npm run verify` before saying a change is done.
