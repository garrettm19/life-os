const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // .claude/ holds Claude Code worktrees: full copies of the repo, linted in their own checkout.
    ignores: ['dist/*', 'dist-ios/*', '.claude/**'],
  },
  {
    // Build and maintenance scripts run in Node.
    files: ['scripts/*.{cjs,mjs}'],
    languageOptions: {
      globals: { __dirname: 'readonly', console: 'readonly', process: 'readonly' },
    },
  },
]);
