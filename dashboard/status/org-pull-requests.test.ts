import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explicitPrAuthor } from './org-pull-requests.ts';

test('unconfigured PR identity uses the existing authenticated lookup', () => {
  assert.equal(explicitPrAuthor(undefined), null);
  assert.equal(explicitPrAuthor('  '), null);
});

test('an explicit PR author is trimmed and safe to use in GitHub search', () => {
  assert.equal(explicitPrAuthor('  example-user  '), 'example-user');
  assert.equal(explicitPrAuthor('A1'), 'A1');
  for (const input of ['bad name', 'user:someone', 'user%20', '../other', '-leading', 'trailing-'])
    assert.throws(() => explicitPrAuthor(input), /Invalid LOCALCI_PR_AUTHOR/);
});
