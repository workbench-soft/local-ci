import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const runner = new URL('../../runner/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, runner), 'utf8');

test('each Windows job loads the junction preload that the installer copies', () => {
  assert.match(read('job-environment.ps1'), /NODE_OPTIONS = .*pnpm-junctions\.cjs/);
  assert.match(read('install.ps1'), /Copy-Item .*'pnpm-junctions\.cjs'/);
});

test(
  'the Windows hook drops node_modules with old links once, and only with the preload on',
  { skip: process.platform !== 'win32' },
  () => {
    const root = mkdtempSync(join(tmpdir(), 'runner links '));
    const work = join(root, 'work');
    const app = join(work, 'shop', 'shop');
    const modules = [join(app, 'node_modules'), join(app, 'apps', 'app', 'node_modules')];
    const fill = () => {
      for (const folder of modules) mkdirSync(join(folder, 'expo'), { recursive: true });
    };
    const run = (options: string) => {
      const wrapper = join(root, 'clean-work-windows.sh').replaceAll('\\', '/');
      const env = { ...process.env, RUNNER_WORKSPACE: join(work, 'shop'), NODE_OPTIONS: options };
      const result = spawnSync('bash', ['-e', wrapper], { encoding: 'utf8', env });
      assert.equal(result.status, 0, result.stderr);
    };
    const left = () => modules.map((folder) => existsSync(folder));
    try {
      copyFileSync(new URL('clean-work-windows.sh', runner), join(root, 'clean-work-windows.sh'));
      writeFileSync(join(root, 'clean-work.ps1'), 'exit 0\n');
      fill();
      run('');
      assert.deepEqual(left(), [true, true]);
      run('--require "C:/hooks/pnpm-junctions.cjs"');
      assert.deepEqual(left(), [false, false]);
      fill();
      run('--require "C:/hooks/pnpm-junctions.cjs"');
      assert.deepEqual(left(), [true, true]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
