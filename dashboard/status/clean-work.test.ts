import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const hook = join(import.meta.dirname, '..', '..', 'runner', 'clean-work.ps1');

// A work folder like C:\ci\3: the current repo, an old one, a fresh one and the runner's own folders.
function workFolder() {
  const root = mkdtempSync(join(tmpdir(), 'clean-work-'));
  for (const name of ['current', 'old', 'fresh', '_actions', '_temp']) mkdirSync(join(root, name));
  const tenDaysAgo = new Date(Date.now() - 10 * 24 * 3600 * 1000);
  utimesSync(join(root, 'old'), tenDaysAgo, tenDaysAgo);
  return root;
}

// The emulator folder sits in the test folder, so a test run leaves the PC's own overlays alone.
// The tool cache sits there too, since a runner job sets RUNNER_TOOL_CACHE to the real one.
function runHook(
  root: string,
  minFreeGb: number,
  emulatorTemp = join(root, 'emulator'),
  toolCache = join(root, 'tool-cache'),
) {
  return new Promise<string>((resolve, reject) =>
    execFile(
      'powershell',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        hook,
        '-Workspace',
        join(root, 'current'),
        '-EmulatorTemp',
        emulatorTemp,
        '-ToolCache',
        toolCache,
      ],
      { env: { ...process.env, RUNNER_CLEAN_MIN_FREE_GB: String(minFreeGb) } },
      (error, out) => (error ? reject(error) : resolve(out)),
    ),
  );
}

// Detached deletion may leave trash folders and its own log while the hook returns.
const kept = (root: string) =>
  readdirSync(root)
    .filter((name) => !name.startsWith('_trash-') && name !== 'clean-work-trash.log')
    .sort();

test(
  'the hook removes repos unused for 3 days and keeps the rest',
  { skip: process.platform !== 'win32' },
  async () => {
    const root = workFolder();
    await runHook(root, 0);
    assert.deepEqual(kept(root), ['_actions', '_temp', 'current', 'fresh']);
  },
);

test('on a full disk the hook keeps only the current repo', { skip: process.platform !== 'win32' }, async () => {
  const root = workFolder();
  await runHook(root, 1_000_000);
  assert.deepEqual(kept(root), ['_actions', '_temp', 'current']);
});

test('the hook removes emulator overlays older than a day', { skip: process.platform !== 'win32' }, async () => {
  const root = workFolder();
  const emulator = mkdtempSync(join(tmpdir(), 'clean-emulator-'));
  for (const name of ['old.tmp.qcow2', 'fresh.tmp.qcow2', 'old.dat']) writeFileSync(join(emulator, name), '');
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 3600 * 1000);
  for (const name of ['old.tmp.qcow2', 'old.dat']) utimesSync(join(emulator, name), twoDaysAgo, twoDaysAgo);
  await runHook(root, 0, emulator);
  assert.deepEqual(readdirSync(emulator).sort(), ['fresh.tmp.qcow2', 'old.dat']);
});

test(
  'the hook removes kept app folders unused for 7 days and keeps setup tools',
  { skip: process.platform !== 'win32' },
  async () => {
    const root = workFolder();
    const cache = mkdtempSync(join(tmpdir(), 'clean-tool-'));
    const old = new Date(Date.now() - 8 * 24 * 3600 * 1000);
    const shared = ['app-modules/RUNNER-1', 'app-modules/RUNNER-2', 'node/24.0.0/x64'].map((path) => join(cache, path));
    const own = ['app-apk', 'app-aab'].map((name) => join(root, '_tool', name));
    for (const folder of [...shared, ...own]) mkdirSync(folder, { recursive: true });
    writeFileSync(join(cache, 'node', '24.0.0', 'x64.complete'), '');
    for (const path of [shared[0], join(cache, 'node', '24.0.0'), own[0]]) utimesSync(path, old, old);
    await runHook(root, 0, join(root, 'emulator'), cache);
    assert.deepEqual(readdirSync(join(cache, 'app-modules')), ['RUNNER-2']);
    assert.deepEqual(readdirSync(join(cache, 'node')), ['24.0.0']);
    assert.deepEqual(readdirSync(join(root, '_tool')), ['app-aab']);
  },
);

test(
  'the trash delete empties every trash folder and logs each one',
  { skip: process.platform !== 'win32' },
  async () => {
    const root = workFolder();
    for (const name of ['_trash-1-old', '_trash-2-node_modules-old']) {
      mkdirSync(join(root, name, 'a', 'b'), { recursive: true });
      writeFileSync(join(root, name, 'a', 'b', 'file.txt'), 'x');
    }
    await new Promise<void>((resolve, reject) =>
      execFile(
        'powershell',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', hook, '-DeleteTrash', root],
        (error) => (error ? reject(error) : resolve()),
      ),
    );
    assert.deepEqual(readdirSync(root).sort(), [
      '_actions',
      '_temp',
      'clean-work-trash.log',
      'current',
      'fresh',
      'old',
    ]);
    const log = readFileSync(join(root, 'clean-work-trash.log'), 'utf8');
    assert.match(log, /deleted _trash-1-old/);
    assert.match(log, /deleted _trash-2-node_modules-old/);
    assert.match(log, / end\r?\n?$/);
  },
);
