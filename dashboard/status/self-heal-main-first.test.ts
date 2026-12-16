import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeAfterPreparation } from './repair-verification-policy.ts';

test('only deterministic repairs can merge before optional branch checks', () => {
  for (const kind of [
    'oxfmt',
    'ruff-format',
    'ruff-lint',
    'oxlint',
    'markdownlint',
    'rustfmt',
    'ktlint',
    'shfmt',
  ] as const)
    assert.equal(mergeAfterPreparation(kind), true, kind);
  assert.equal(mergeAfterPreparation('ai'), false);
});
