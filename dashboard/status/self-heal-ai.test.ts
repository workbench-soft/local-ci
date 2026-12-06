import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiContext, aiPath } from './self-heal-ai-context.ts';
import { applyAiProposal } from './self-heal-ai-patch.ts';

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

test('a failing test adds read-only context and its imported implementation source', () => {
  const testPath = 'tests/player.test.ts';
  const testSource = {
    path: testPath,
    text: 'import { play } from "../src/player.ts";\n// token=secretvalue\nexpect(play()).toBe(true);\n',
  };
  const context = aiContext(testPath + ':3: AssertionError: expected true', [path, testPath], [testSource]);
  assert.deepEqual(context.paths, [path]);
  assert.equal(context.tests.length, 1);
  assert.equal(context.tests[0].path, testPath);
  assert.equal(context.tests[0].text.includes('secretvalue'), false);
  assert.equal(aiPath(testPath), false);
  assert.throws(() =>
    applyAiProposal(proposal('expect(play()).toBe(true);', 'expect(play()).toBe(false);', testPath), [testSource]),
  );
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

test('AI edits at most three distinct application source files', () => {
  const sources = [1, 2, 3, 4].map((i) => ({
    path: `src/component${i}.ts`,
    text: `export const value = ${i};\n`,
  }));
  const edits = sources.map((file) => ({
    path: file.path,
    old: file.text,
    new: file.text.replace('value', 'result'),
  }));
  assert.throws(() => applyAiProposal(JSON.stringify({ edits }), sources));
  assert.equal(applyAiProposal(JSON.stringify({ edits: edits.slice(0, 3) }), sources).length, 3);
});
