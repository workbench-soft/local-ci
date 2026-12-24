import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// A size in px ignores the text size a person sets in the browser.
test('the stylesheets give text sizes in rem', () => {
  const files = globSync('app/**/*.css');
  assert(files.length > 10);
  const inPx = files.filter((file) => /^\s*(font-size|line-height): [\d.]+px/m.test(readFileSync(file, 'utf8')));
  assert.deepEqual(inPx, []);
});
