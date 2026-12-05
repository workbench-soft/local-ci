import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fixture, root } from './macos-fixture.mjs';
const lite = join(root, 'runner/setup/macos-lite.sh');
test('Lite reuses a verified Node.js 22 without installing heavy tools', (t) => {
  const f = fixture(t);
  const home = join(f.directory, 'user');
  f.executable(join(home, 'actions-runner/lite-node/bin/node'), 'echo v22.21.1');
  f.command('curl', 'echo unexpected > "$WBS_TEST_LOG"; exit 99');
  const result = f.run(`source "${lite}"; wbs_setup_lite_environment; "$WBS_RUNNER_NODE" --version`, { HOME: home });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /v22.21.1/);
  assert.equal(existsSync(f.env.WBS_TEST_LOG), false);
});
test('Lite rejects corrupt verified Node downloads before extracting', (t) => {
  const f = fixture(t);
  const home = join(f.directory, 'user');
  f.command('curl', `while [ "$1" != -o ]; do shift; done; if [[ "$2" = *SHASUMS* ]]; then echo 'a  node-v22.21.1-darwin-arm64.tar.gz' > "$2"; else echo corrupt > "$2"; fi`);
  f.command('shasum', 'exit 1');
  f.command('tar', 'echo extracted > "$WBS_TEST_LOG"; exit 99');
  const result = f.run(`source "${lite}"; wbs_setup_lite_environment`, { HOME: home });
  assert.notEqual(result.status, 0);
  assert.equal(existsSync(f.env.WBS_TEST_LOG), false);
});
