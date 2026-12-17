import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../../runner/execution-policy.ps1', import.meta.url));

// Fake registry cmdlets report the given policy and record each write.
const run = (policy: string) => {
  const value = policy ? `[pscustomobject]@{ ExecutionPolicy = '${policy}' }` : '$null';
  const fake = [
    '$global:writes = @()',
    `function Get-ItemProperty { ${value} }`,
    'function Set-ItemProperty { param($Path, $Name, $Value) $global:writes += "$Name=$Value" }',
    `& '${script}'`,
    '"WRITES:" + ($global:writes -join "|")',
  ].join('\n');
  const result = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', fake], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

test('the installer runs the execution policy step', () => {
  const install = readFileSync(new URL('../../runner/install.ps1', import.meta.url), 'utf8');
  assert.match(install, /'execution-policy\.ps1'/);
});

test('allows local scripts only when the machine blocks them', { skip: process.platform !== 'win32' }, () => {
  assert.match(run('Restricted'), /WRITES:ExecutionPolicy=RemoteSigned/);
  assert.match(run(''), /WRITES:ExecutionPolicy=RemoteSigned/);
  assert.match(run('RemoteSigned'), /WRITES:\r?\n/);
  assert.match(run('Unrestricted'), /WRITES:\r?\n/);
});
