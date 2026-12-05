import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RepairKind } from './self-heal-policy.ts';
import { packageRoots, rustManifests, shellFormats } from './self-heal-tools.ts';
import { command, exists, type Options } from './self-heal-format-command.ts';

export async function format(kind: RepairKind, options: Options): Promise<void> {
  const { cwd } = options;
  const mise = (args: string[], dir = cwd) => command('mise', args, { ...options, cwd: dir });
  const config = (await exists(join(cwd, 'mise.toml'))) ? await readFile(join(cwd, 'mise.toml'), 'utf8') : '';
  if (!config) throw new Error('No pinned mise tool configuration');
  if (kind === 'ruff-format' || kind === 'ruff-lint') {
    await mise(['install', 'ruff']);
    await mise(['x', '--', 'ruff', ...(kind === 'ruff-format' ? ['format'] : ['check', '--fix', '--no-unsafe-fixes'])]);
    return;
  }
  if (kind === 'markdownlint') {
    await mise(['install', 'node', 'npm:markdownlint-cli2']);
    await mise(['x', '--', 'markdownlint-cli2', '--fix']);
    return;
  }
  if (kind === 'oxfmt' && /"npm:oxfmt"\s*=/.test(config)) {
    await mise(['install', 'node', 'npm:oxfmt']);
    await mise(['x', '--', 'oxfmt']);
    return;
  }
  const tracked = (await command('git', ['ls-files', '-z'], options)).split('\0').filter(Boolean);
  if (kind === 'oxfmt' || kind === 'oxlint') {
    // Discover tracked pnpm packages instead of assuming a fixed directory layout.
    // Install once per lockfile and skip lifecycle scripts.
    const installed = new Set<string>();
    let found = false;
    for (const { dir: relative, installDir: relativeInstall } of packageRoots(tracked)) {
      const dir = join(cwd, relative);
      const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      if (!pkg.dependencies?.[kind] && !pkg.devDependencies?.[kind]) continue;
      const installDir = join(cwd, relativeInstall);
      if (!installed.has(installDir)) {
        await mise(['install', 'node', 'pnpm'], installDir);
        await mise(['x', '--', 'pnpm', 'install', '--frozen-lockfile', '--ignore-scripts'], installDir);
        installed.add(installDir);
      }
      await mise(['x', '--', 'pnpm', 'exec', kind, ...(kind === 'oxlint' ? ['--fix'] : [])], dir);
      found = true;
    }
    if (!found) throw new Error('No pinned ' + kind + ' package found');
    return;
  }
  if (kind === 'shfmt') {
    const commands = shellFormats(config, tracked);
    if (!commands.length || !/^shfmt\s*=/m.test(config)) throw new Error('No pinned shell formatter check');
    await mise(['install', 'shfmt']);
    for (const { flags, files } of commands) {
      // Bound command length on Windows without changing the formatter options.
      for (let i = 0; i < files.length; i += 20) {
        const batch = files.slice(i, i + 20);
        await mise(['x', '--', 'shfmt', ...flags, '-w', ...batch]);
        await mise(['x', '--', 'shfmt', ...flags, '-d', ...batch]);
      }
    }
    return;
  }
  if (kind === 'rustfmt') {
    const manifests = rustManifests(tracked);
    if (!manifests.length || !/^rust\s*=/m.test(config)) throw new Error('No pinned Rust formatter');
    await mise(['install', 'rust']);
    for (const manifest of manifests) {
      await mise(['x', '--', 'cargo', 'fmt', '--all', '--manifest-path', manifest]);
      await mise(['x', '--', 'cargo', 'fmt', '--all', '--manifest-path', manifest, '--check']);
    }
    return;
  }
  // Use the repository's dedicated Kotlin task, not all unrelated format tasks.
  if (kind === 'ktlint') {
    if (!/^java\s*=/m.test(config)) throw new Error('No pinned JDK for Kotlin formatter');
    const tools = ['java', ...(/^ktlint\s*=/m.test(config) ? ['ktlint'] : [])];
    await mise(['install', ...tools]);
    if (/^\[tasks\."format:kotlin"\]/m.test(config)) {
      await mise(['run', 'format:kotlin']);
      return;
    }
    // Gradle wrapper projects may expose ktlintCheck without a format task.
    const roots = ['', 'android'];
    for (const relative of roots) {
      // This repair checkout is created at runtime, outside the dashboard bundle.
      const dir = join(/* turbopackIgnore: true */ cwd, relative);
      if (!(await exists(join(dir, 'gradlew'))) || !(await exists(join(dir, 'gradlew.bat')))) continue;
      if (process.platform === 'win32')
        await mise(['x', '--', 'cmd.exe', '/d', '/c', 'gradlew.bat', 'ktlintFormat'], dir);
      else await mise(['x', '--', 'sh', './gradlew', 'ktlintFormat'], dir);
      return;
    }
    throw new Error('No pinned Kotlin formatter task or Gradle wrapper');
  }
}
