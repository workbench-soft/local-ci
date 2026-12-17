import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../../runner/execution-policy.ps1', import.meta.url));

// Fake policy cmdlets report the given scopes and record each set call.
const run = (machine: string, user: string, group = 'Undefined') => {
  const fake = [
    '$global:calls = @()',
    `$global:scopes = @{ MachinePolicy = '${group}'; UserPolicy = 'Undefined'; CurrentUser = '${user}'; LocalMachine = '${machine}' }`,
    "function Get-ExecutionPolicy { param([switch]$List, $Scope) if ($List) { 'list' } else { $global:scopes[$Scope] } }",
    'function Set-ExecutionPolicy { param($ExecutionPolicy, $Scope, [switch]$Force) $global:calls += "$Scope=$ExecutionPolicy" }',
    `& '${script}' 3>&1`,
    '"CALLS:" + ($global:calls -join "|")',
  ].join('\n');
  const result = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', fake], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

test('the installer runs the execution policy step', () => {
  const install = readFileSync(new URL('../../runner/install.ps1', import.meta.url), 'utf8');
  assert.match(install, /'execution-policy\.ps1'/);
});

test('lifts only the scopes that block local scripts', { skip: process.platform !== 'win32' }, () => {
  assert.match(run('Restricted', 'Undefined'), /CALLS:LocalMachine=RemoteSigned\r?\n/);
  assert.match(run('Undefined', 'Restricted'), /CALLS:LocalMachine=RemoteSigned\|CurrentUser=RemoteSigned/);
  assert.match(run('RemoteSigned', 'Undefined'), /CALLS:\r?\n/);
  assert.match(run('Bypass', 'Unrestricted'), /CALLS:\r?\n/);
});

test('warns when a group policy holds the policy', { skip: process.platform !== 'win32' }, () => {
  assert.match(
    run('RemoteSigned', 'Undefined', 'Restricted'),
    /group policy holds the execution policy at MachinePolicy/,
  );
});
