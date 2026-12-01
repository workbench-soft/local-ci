import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyFailure } from './self-heal-policy.ts';
import { packageRoots, rustManifests, shellFormats, shellRepairPath } from './self-heal-tools.ts';

test('shell format recovery mirrors repository-specific indentation and tracked paths', () => {
  const tracked = [
    'install.sh',
    'runner/install.sh',
    '.github/scripts/release.sh',
    '.github/workflows/checks.yml',
    '.husky/pre-push',
    '.githooks/pre-push',
    '_run/install.sh',
    'scripts/deploy-check.sh',
  ];
  assert.deepEqual(shellFormats('run = ["shfmt -i 0 -d install.sh runner/install.sh"]', tracked), [
    { flags: ['-i', '0'], files: ['install.sh', 'runner/install.sh'] },
  ]);
  assert.deepEqual(shellFormats('run = ["shfmt -i 2 -ci -d .github/scripts .husky/pre-push"]', tracked), [
    { flags: ['-i', '2', '-ci'], files: ['.github/scripts/release.sh', '.husky/pre-push'] },
  ]);
  assert.deepEqual(shellFormats('run = ["shfmt -i 2 -ci -d _run/install.sh .github/scripts"]', tracked), [
    { flags: ['-i', '2', '-ci'], files: ['.github/scripts/release.sh', '_run/install.sh'] },
  ]);
});

test('shell formatting cannot target workflow, non-shell configuration or external paths', () => {
  for (const path of [
    '.github/workflows/checks.yml',
    'package.json',
    '../evil.sh',
    '/tmp/evil.sh',
    '.env.sh',
    'a/../../evil.sh',
  ])
    assert.equal(shellRepairPath(path), false);
  assert.equal(shellRepairPath('.github/scripts/release.sh'), true);
  assert.equal(shellRepairPath('.githooks/pre-push'), true);
  for (const config of [
    'run = "shfmt -d ../scripts"',
    'run = "shfmt -d scripts; evil"',
    'run = "shfmt -d $(other)"',
    'run = "shfmt -d -w scripts"',
    'run = "shfmt -d --help scripts"',
  ])
    assert.deepEqual(shellFormats(config, ['scripts/a.sh']), []);
});

test('Rust and pnpm targets discover actual tracked workspaces', () => {
  assert.deepEqual(rustManifests(['Cargo.toml', 'crates/a/Cargo.toml']), ['Cargo.toml']);
  assert.deepEqual(rustManifests(['crates/Cargo.toml', 'crates/a/Cargo.toml', 'worker/Cargo.toml']), [
    'crates/Cargo.toml',
    'worker/Cargo.toml',
  ]);
  assert.deepEqual(
    packageRoots([
      'package.json',
      'pnpm-lock.yaml',
      'packages/audio-restore/package.json',
      'web/package.json',
      'web/pnpm-lock.yaml',
      'apps/mobile/native/package.json',
      '.hidden/package.json',
    ]),
    [
      { dir: '', installDir: '' },
      { dir: 'apps/mobile/native', installDir: '' },
      { dir: 'packages/audio-restore', installDir: '' },
      { dir: 'web', installDir: 'web' },
    ],
  );
  assert.deepEqual(packageRoots(['package.json']), []);
});

test('follow-up logs retain formatter recognition with GitHub timestamp prefixes', () => {
  assert.equal(
    classifyFailure(
      '2026-12-01T22:00:01.123Z shfmt -i 2 -ci -d .github/scripts\n2026-12-01T22:00:02.123Z diff -u a.sh b.sh',
      'lint',
      'failure',
    ),
    'shfmt',
  );
});
