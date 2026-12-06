import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const workflow = readFileSync(join(import.meta.dirname, '..', '..', '.github/workflows/checks.yml'), 'utf8');

test('formatter repair evidence uses the shell required by its cleanup trap', () => {
  const step = workflow.split('      - name: Show oxfmt repair diff for AutoHeal\n')[1]?.split('\n      - ')[0] ?? '';
  assert.match(step, /^        shell: bash$/m);
  assert.match(step, /trap 'git restore -- \.' EXIT/);
  assert.match(step, /mise x -- pnpm format\n          git diff -- \./);
});

test('formatter failures still block publication after evidence collection', () => {
  const step = workflow.split('      - name: Enforce formatting result\n')[1]?.split('\n      - ')[0] ?? '';
  assert.ok(step.includes("if: always() && steps.format_check.outcome == 'failure'"));
  assert.match(step, /^        run: exit 1$/m);
});
