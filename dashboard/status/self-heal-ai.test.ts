import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiContext, aiPath, applyAiProposal } from './self-heal-ai.ts';

const path = 'src/player.ts';
const source = { path, text: 'const value = 1;\nexport const next = value + 1;\n' };
const proposal = (old: string, replacement: string, target = path) =>
  JSON.stringify({ edits: [{ path: target, old, new: replacement }] });

test('model context is restricted to tracked application files mentioned in diagnostics', () => {
  const context = aiContext(
    'src/player.ts:2 error TS2322 token=secretvalue\nunrelated secret line\nsrc/auth.ts:3 error\nsrc/other.ts:2 error\n',
    [path, 'src/auth.ts'],
  );
  assert.deepEqual(context.paths, [path]);
  assert.equal(context.diagnostics.length, 1);
  assert.equal(context.diagnostics[0].includes('secretvalue'), false);
  assert.equal(aiPath('tests/player.test.ts'), false);
  assert.equal(aiPath('test_player.py'), false);
  assert.equal(aiPath('src/security.ts'), false);
});

test('AI accepts only unique complete-line replacements in supplied source', () => {
  assert.deepEqual(applyAiProposal(proposal('const value = 1;\n', 'const value = 2;\n'), [source]), [
    { path, text: 'const value = 2;\nexport const next = value + 1;\n' },
  ]);
  assert.throws(() => applyAiProposal(proposal('value', 'other'), [source]));
  assert.throws(() => applyAiProposal(proposal('missing\n', 'new\n'), [source]));
  assert.throws(() => applyAiProposal(proposal('const value = 1;\n', 'const value = 2;\n', 'src/other.ts'), [source]));
});

test('AI cannot add suppressions, external operations or test edits', () => {
  assert.throws(() => applyAiProposal(proposal('const value = 1;\n', '// @ts-ignore\nconst value = 2;\n'), [source]));
  assert.throws(() =>
    applyAiProposal(proposal('const value = 1;\n', 'const value = fetch("https://example.com");\n'), [source]),
  );
  assert.throws(() =>
    applyAiProposal(proposal('const value = 1;\n', 'const value = 2;\n', 'tests/test_player.py'), [
      { path: 'tests/test_player.py', text: source.text },
    ]),
  );
});
