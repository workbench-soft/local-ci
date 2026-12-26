import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runnerInstallSource } from './runner-install-source.ts';

// The clean scripts repeat what runner/install.ps1 sets up. A change there that
// misses them fails here, and AGENTS.md names the scripts to update.
const repo = join(import.meta.dirname, '..', '..');
const read = (file: string) => readFileSync(join(repo, file), 'utf8');
const line = (source: string, name: string) => new RegExp(`^\\$${name} = .*$`, 'm').exec(source)?.[0];

const install = runnerInstallSource();
const jobEnvironment = read('runner/job-environment.ps1');
const cleanCi = read('windows/clean-ci.ps1');

test('CLEAN-CI.cmd empties the work root that runner/install.ps1 sets', () => {
  assert.ok(line(install, 'workRoot'));
  assert.equal(line(cleanCi, 'workRoot'), line(install, 'workRoot'));
  // Two missing lines are equal too, so the org line has to be there.
  assert.ok(line(install, 'org'));
  assert.equal(line(cleanCi, 'org'), line(install, 'org'));
});

test('the Defender exclusions and the watchdog read the work root, the SDK and the org as runner/install.ps1 does', () => {
  assert.equal(line(read('windows/defender-exclusions.ps1'), 'workRoot'), line(install, 'workRoot'));
  assert.ok(line(install, 'androidHome'));
  assert.equal(line(read('windows/defender-exclusions.ps1'), 'androidHome'), line(install, 'androidHome'));
  // The watchdog sets the org inside a function, so its line is indented.
  assert.ok(read('windows/runner-watchdog.ps1').includes(line(install, 'org') ?? 'no org line'));
});

test('CLEAN-CI.cmd stops the runner tasks that runner/install.ps1 registers', () => {
  assert.match(install, /Task = "GitHub Actions runner \(\$org\$taskSuffix\)"/);
  assert.match(cleanCi, /TaskName -like "GitHub Actions runner \(\$org\*\)"/);
});

test('CLEAN-CI.cmd also restarts the member runner and preserves its work-directory access', () => {
  const task = 'Workbench member runner (workbench-soft)';
  assert.ok(read('runner/enroll/service-windows-task.ps1').includes(`$name = '${task}'`));
  assert.ok(cleanCi.includes(`$_.TaskName -eq '${task}'`));
  assert.match(cleanCi, /Reset-CiWorkDirectory \$folder/);
  assert.ok(read('runner/clean-work.ps1').includes('C:\\ci\\member'));
});

test('runner/install.ps1 copies the clean hook and points each runner at it', () => {
  assert.match(install, /Join-Path \$PSScriptRoot 'clean-work\.ps1'/);
  assert.match(jobEnvironment, /ACTIONS_RUNNER_HOOK_JOB_STARTED = \$cleanHook/);
  // The hook runs job-priority.ps1 from its own folder, and only heavy runners get RUNNER_HEAVY.
  assert.match(install, /Join-Path \$PSScriptRoot 'job-priority\.ps1'/);
  assert.match(jobEnvironment, /if \(\$heavy\) \{ \$jobVars\.RUNNER_HEAVY = '1' \}/);
  assert.match(read('runner/clean-work-windows.sh'), /\$hook_dir\/job-priority\.ps1/);
  assert.match(read('CLEAN-CI.cmd'), /windows\\clean-ci\.ps1/);
});

// A folder that a process holds fails its move. Without the finally every runner stayed stopped.
test('CLEAN-CI.cmd starts the runner tasks again when a move fails', () => {
  assert.match(cleanCi, /\} finally \{[^}]*\$tasks \| Start-ScheduledTask/);
  assert.equal(cleanCi.match(/Start-ScheduledTask/g)?.length, 1);
});

// The jobs' mise lives under the work root, apart from the PC's tools, and a full clean keeps it.
test('runner/install.ps1 gives the jobs their own mise, and CLEAN-CI.cmd keeps it', () => {
  assert.match(install, /\$miseData = Join-Path \$workRoot '_mise'/);
  assert.match(jobEnvironment, /MISE_DATA_DIR = \$miseData/);
  assert.match(jobEnvironment, /MISE_GLOBAL_CONFIG_FILE = Join-Path \$miseData 'config\.toml'/);
  assert.match(cleanCi, /Where-Object Name -ne '_mise'/);
});

// The uv cache sits outside AppData, and the old one grew to 86 GB with no prune.
test('Defender skips a moved cache, the updater prunes the uv cache, the trash script reads the work root', () => {
  assert.match(read('windows/defender-exclusions.ps1'), /\$named = @\(\$env:GRADLE_USER_HOME, \$env:UV_CACHE_DIR,/);
  // A prune waits while a uv program holds the cache, so the updater checks for one first.
  assert.match(read('windows/update.ps1'), /if \(-not \$busy\) \{[^}]*Start-Process uv -ArgumentList 'cache', 'prune'/);
  assert.ok(
    read('scripts/person-steps/delete-ci-trash.ps1').includes(line(install, 'workRoot')!.replace('$workRoot', '$root')),
  );
});

// A job running mise holds _mise\bin\mise.exe, and a copy over it stopped the whole install.
test('runner/install.ps1 goes on when a job holds the jobs mise.exe', () => {
  assert.match(install, /try \{\s*Copy-Item [^\n]*-Destination \$miseExe\s*\} catch \{/);
});

test('runner/install.ps1 puts the retrying gh first on the jobs PATH', () => {
  assert.match(install, /Copy-Item -Force -LiteralPath \(Join-Path \$PSScriptRoot 'gh'\) -Destination \$ghRetryDir/);
  assert.match(install, /\$dirs = @\(\$ghRetryDir, /);
});

test('the Windows installer loads the job environment and gives rustup explicit homes', () => {
  assert.match(install, /\. \(Join-Path \$PSScriptRoot 'job-environment\.ps1'\)/);
  assert.match(install, /Write-RunnerEnvironment \$runner\.Dir/);
  assert.match(jobEnvironment, /\$jobVars\.CARGO_HOME = Join-Path \$HOME '\.cargo'/);
  assert.match(jobEnvironment, /\$jobVars\.RUSTUP_HOME = Join-Path \$HOME '\.rustup'/);
});
