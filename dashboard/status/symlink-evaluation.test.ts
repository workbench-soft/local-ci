import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../../runner/symlink-evaluation.ps1', import.meta.url));

// A fake fsutil reports the given state and records each set call.
const run = (
  localState: string,
  query = `'Local-to-local symbolic link evaluation is: ${localState}'; 'Remote-to-local symbolic link evaluation is: DISABLED'`,
) => {
  const fake = [
    '$global:calls = @()',
    'function fsutil { $global:calls += ($args -join " ");',
    `  if ($args[1] -eq 'query') { ${query} } else { $global:LASTEXITCODE = 0 } }`,
    `& '${script}'`,
    '"CALLS:" + ($global:calls -join "|")',
  ].join('\n');
  const result = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', fake], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

test('turns local links on when the query finds no setting', { skip: process.platform !== 'win32' }, () => {
  // FENRIR-4 printed this and refused local links in Link probe run 50042233553.
  const output = run('', '"Error 2: The system cannot find the file specified."');
  assert.match(
    output,
    /CALLS:behavior query SymlinkEvaluation\|behavior set SymlinkEvaluation L2L:1 L2R:0 R2L:0 R2R:0\|/,
  );
});

test('the installer runs the symlink step', () => {
  const install = readFileSync(new URL('../../runner/install.ps1', import.meta.url), 'utf8');
  assert.match(install, /'symlink-evaluation\.ps1'/);
});

test('turns local links on only when they are off', { skip: process.platform !== 'win32' }, () => {
  assert.match(
    run('DISABLED'),
    /CALLS:behavior query SymlinkEvaluation\|behavior set SymlinkEvaluation L2L:1\|behavior query SymlinkEvaluation\r?\n/,
  );
  assert.match(run('ENABLED'), /CALLS:behavior query SymlinkEvaluation\|behavior query SymlinkEvaluation\r?\n/);
});

test('then proves a read through fresh links', { skip: process.platform !== 'win32' }, () => {
  assert.match(run('ENABLED'), /junction: read 'ok' through the link/);
});

const probe = fileURLToPath(new URL('../../runner/link-probe.ps1', import.meta.url));
test(
  'the probe reads through a symlink, a relative symlink and a junction',
  { skip: process.platform !== 'win32' },
  () => {
    const result = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', probe], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    for (const kind of ['symlink', 'relative symlink', 'junction'])
      assert.match(result.stdout, new RegExp(`(^|\\n)${kind}: read 'ok'`));
  },
);
