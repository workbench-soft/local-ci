import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const workflow = readFileSync(join(import.meta.dirname, '../../.github/workflows/checks.yml'), 'utf8');
const scripts = workflow.split(/^  scripts:\s*$/m)[1]?.split(/^  [\w-]+:\s*$/m)[0] ?? '';

test('Windows scripts checks reuse mise from the source guard without skipping validation', () => {
  assert.match(scripts, /runs-on: windows-latest/);
  assert.doesNotMatch(scripts, /uses: jdx\/mise-action/);
  const guard = scripts.search(/uses: workbench-soft\/ci\/actions\/source-lines@[a-f0-9]{40}/);
  const install = scripts.indexOf('- run: mise install');
  const lint = scripts.indexOf('- run: mise run lint-scripts');
  assert.ok(guard >= 0 && guard < install && install < lint);
  assert.match(scripts, /\[Management\.Automation\.Language\.Parser\]::ParseFile/);
  assert.match(scripts, /exit \$bad/);
});
