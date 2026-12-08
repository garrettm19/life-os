import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// CI runs the browser tests on Linux, where a hard-coded Control passes. On macOS, Ctrl-click opens
// a context menu instead of a new tab, so specs must ask for ControlOrMeta.
describe('browser test click modifiers', () => {
  it('never hard-codes the new-tab modifier of one platform', () => {
    const folder = join(__dirname, '../../../e2e');
    const specs = readdirSync(folder).filter((name) => name.endsWith('.ts'));
    expect(specs).toContain('show-what-you-use.spec.ts');
    const hardCoded = specs.filter((name) =>
      /modifiers:\s*\[[^\]]*['"](Control|Meta)['"]/.test(readFileSync(join(folder, name), 'utf8')),
    );
    expect(hardCoded).toEqual([]);
  });
});
