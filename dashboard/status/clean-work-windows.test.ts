import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const runner = new URL('../../runner/', import.meta.url);

test('both Windows installers select the shell cleanup entry point', () => {
  const owner = readFileSync(new URL('install.ps1', runner), 'utf8');
  const member = readFileSync(new URL('enroll/environment.ts', runner), 'utf8');
  assert.match(owner, /\$cleanHook = .*clean-work-windows\.sh/);
  assert.match(owner, /Copy-Item .*clean-work\.ps1.*clean-work-windows\.sh/);
  assert.match(member, /const hook = .*clean-work-windows\.sh/);
  assert.match(member, /copyFile\(.*clean-work-windows\.sh.*hook\)/);
});

test(
  'Windows hook runs a local script under Restricted and propagates its exit code',
  { skip: process.platform !== 'win32' },
  () => {
    const root = mkdtempSync(join(tmpdir(), 'runner hook '));
    try {
      const wrapper = join(root, 'clean-work-windows.sh');
      copyFileSync(new URL('clean-work-windows.sh', runner), wrapper);
      writeFileSync(join(root, 'clean-work.ps1'), "Write-Output 'cleanup ran'\nexit 17\n");
      // A failing priority step on a heavy runner leaves the cleanup and its exit code alone.
      writeFileSync(join(root, 'job-priority.ps1'), "Write-Output 'priority ran'\nexit 3\n");
      const result = spawnSync('bash', ['-e', wrapper.replaceAll('\\', '/')], {
        encoding: 'utf8',
        env: { ...process.env, PSExecutionPolicyPreference: 'Restricted', RUNNER_HEAVY: '1' },
      });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 17, result.stderr);
      assert.match(result.stdout, /priority ran[\s\S]*cleanup ran/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
