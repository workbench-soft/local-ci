import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fixture, root } from "./macos-fixture.mjs";

const quoted = (value) => `'${value.replaceAll("'", "'\\''")}'`;
const bootstrap = quoted(join(root, "setup-runner.sh"));
const android = `set -euo pipefail; source ${quoted(join(root, "runner/setup/macos-android.sh"))}; wbs_install_android`;

test("the plan is read-only and available without macOS or downloaded tools", (t) => {
  const f = fixture(t);
  f.command("curl", 'echo unexpected > "$WBS_TEST_LOG"; exit 99');
  const result = f.run(`/bin/bash ${bootstrap} --plan`);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /GitHub sign-in[\s\S]*Lite needs 8 GiB/);
  assert.equal(existsSync(f.env.WBS_TEST_LOG), false);
});

test("unsupported systems stop before requesting enrollment or installing anything", (t) => {
  const f = fixture(t);
  f.command("uname", "echo Linux");
  f.command("curl", 'echo unexpected > "$WBS_TEST_LOG"; exit 99');
  const result = f.run(`/bin/bash ${bootstrap}`);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /macOS Terminal/);
  assert.equal(existsSync(f.env.WBS_TEST_LOG), false);
});

for (const health of ['{"ready":false}', "invalid JSON", '{"ready":"true"}']) {
  test(`unavailable or invalid readiness stops before source download: ${health}`, (t) => {
    const f = fixture(t);
    f.command("uname", '[ "$1" = -s ] && echo Darwin || echo arm64');
    f.command("id", "echo 501");
    f.command("sw_vers", "echo 15.0");
    f.command("sysctl", "exit 1");
    f.command(
      "curl",
      'case "$*" in */health*) printf "%s" "$WBS_TEST_HEALTH" ;; *) echo unexpected > "$WBS_TEST_LOG"; exit 99 ;; esac',
    );
    f.command(
      "osascript",
      `exec ${quoted(process.execPath)} -e 'const a=process.argv.slice(-2),o=JSON.parse(a[0]); console.log(a[1]==="ready"?String(o.ready===true):o.object.sha)' "$@"`,
    );
    const result = f.run(`/bin/bash ${bootstrap}`, { WBS_TEST_HEALTH: health });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /No tools were installed/);
    assert.equal(existsSync(f.env.WBS_TEST_LOG), false);
  });
}

test("an Android checksum mismatch stops before extraction and cleans its download", (t) => {
  const f = fixture(t);
  f.command("curl", 'while [ "$1" != -o ]; do shift; done; printf corrupt > "$2"');
  f.command("unzip", 'echo unexpected > "$WBS_TEST_LOG"; exit 99');
  const result = f.run(android);
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /FAILED|checksum/);
  assert.equal(existsSync(f.env.WBS_TEST_LOG), false);
  assert.deepEqual(readdirSync(f.env.TMPDIR), []);
});

test("an existing Android tool install is reused, every package is checked, and yes SIGPIPE is safe", (t) => {
  const f = fixture(t);
  f.command("curl", 'echo unexpected-download > "$WBS_TEST_LOG"; exit 99');
  f.executable(
    join(f.env.ANDROID_HOME, "cmdline-tools/workbench-15859902/bin/sdkmanager"),
    'printf "%s\\n" "$*" >> "$WBS_TEST_LOG"; [ "$2" = --install ] || exit 0; shift 2; for p in "$@"; do d="$ANDROID_HOME/${p//;/\\/}"; mkdir -p "$d"; touch "$d/package.xml"; done',
  );
  const result = f.run(android);
  assert.equal(result.status, 0, result.stderr);
  const log = readFileSync(f.env.WBS_TEST_LOG, "utf8");
  assert.match(log, /--licenses/);
  assert.match(log, /ndk;27\.1\.12297006/);
  assert.doesNotMatch(log, /unexpected-download/);
  assert.deepEqual(readdirSync(f.env.TMPDIR), []);
});

test("Android license errors stop setup before package installation", (t) => {
  const f = fixture(t);
  f.executable(
    join(f.env.ANDROID_HOME, "cmdline-tools/workbench-15859902/bin/sdkmanager"),
    'printf "%s\\n" "$*" >> "$WBS_TEST_LOG"; exit 7',
  );
  const result = f.run(android);
  assert.equal(result.status, 7, result.stderr);
  assert.doesNotMatch(readFileSync(f.env.WBS_TEST_LOG, "utf8"), /--install/);
  assert.deepEqual(readdirSync(f.env.TMPDIR), []);
});

test("a successful SDK command that leaves a missing package is rejected", (t) => {
  const f = fixture(t);
  f.executable(
    join(f.env.ANDROID_HOME, "cmdline-tools/workbench-15859902/bin/sdkmanager"),
    "exit 0",
  );
  const result = f.run(android);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /package did not install/);
});
