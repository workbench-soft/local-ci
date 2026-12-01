import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, lstat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { aiContext, aiPath, askForPatch } from './self-heal-ai.ts';
import { repairablePath, repairBranch, type RepairKind } from './self-heal-policy.ts';

const exec = promisify(execFile);
const timeout = 15 * 60_000;
type Options = { cwd: string; env: NodeJS.ProcessEnv };
export type FileEdit = { path: string; content: string; mode: '100644' | '100755' };

// Do not pass the dashboard's GitHub token, store secrets or unrelated service credentials to the formatter.
function cleanEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { NODE_ENV: 'development' };
  for (const [key, value] of Object.entries(process.env)) {
    if (
      /^(PATH|HOME|USERPROFILE|USERNAME|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|PROGRAMFILES(?:\(X86\))?|PROGRAMDATA|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|ANDROID_HOME|ANDROID_SDK_ROOT|MISE_DATA_DIR|CARGO_HOME|RUSTUP_HOME|SSL_CERT_FILE|SSL_CERT_DIR)$/i.test(
        key,
      )
    )
      env[key] = value;
  }
  return { ...env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', MISE_YES: '1', CI: 'true' };
}

async function command(file: string, args: string[], options: Options): Promise<string> {
  try {
    return (await exec(file, args, { ...options, timeout, maxBuffer: 8 * 1024 * 1024, windowsHide: true })).stdout;
  } catch (error) {
    // Avoid printing subprocess output: it can contain sensitive environment or registry details.
    const code = (error as { code?: string | number }).code;
    throw new Error(file + ' ' + args[0] + ' failed (' + String(code ?? 'timeout') + ')');
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isFile();
  } catch {
    return false;
  }
}

async function format(kind: RepairKind, options: Options): Promise<void> {
  const { cwd } = options;
  const mise = (args: string[], dir = cwd) => command('mise', args, { ...options, cwd: dir });
  const config = (await exists(join(cwd, 'mise.toml'))) ? await readFile(join(cwd, 'mise.toml'), 'utf8') : '';
  if (!config) throw new Error('No pinned mise tool configuration');
  if (kind === 'ruff-format' || kind === 'ruff-lint') {
    await mise(['install', 'ruff']);
    await mise(['x', '--', 'ruff', ...(kind === 'ruff-format' ? ['format'] : ['check', '--fix'])]);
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
  if (kind === 'oxfmt' || kind === 'oxlint') {
    // Install only pinned JS dependencies. Package lifecycle scripts are not needed by these formatters.
    const roots = ['', 'dashboard', 'webos', 'desktop', 'web', 'site', 'apps/mobile', 'apps/shuttrix'];
    let found = false;
    for (const relative of roots) {
      const dir = join(cwd, relative);
      if (!(await exists(join(dir, 'package.json')))) continue;
      const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      if (!pkg.dependencies?.[kind] && !pkg.devDependencies?.[kind]) continue;
      const installDir = existsSync(join(dir, 'pnpm-lock.yaml')) ? dir : cwd;
      if (!(await exists(join(installDir, 'pnpm-lock.yaml')))) continue;
      await mise(['install', 'node', 'pnpm'], installDir);
      await mise(['x', '--', 'pnpm', 'install', '--frozen-lockfile', '--ignore-scripts'], installDir);
      await mise(['x', '--', 'pnpm', 'exec', kind, ...(kind === 'oxlint' ? ['--fix'] : [])], dir);
      found = true;
    }
    if (!found) throw new Error('No pinned ' + kind + ' package found');
    return;
  }
  // Native formatters use the repository's own format task: it knows the correct Gradle and Cargo roots.
  if (kind === 'ktlint' && /^\[tasks\."format:kotlin"\]/m.test(config)) {
    await mise(['install']);
    await mise(['run', 'format:kotlin']);
    return;
  }
  if (!/^\[tasks\.format\]/m.test(config)) throw new Error('No pinned native format task');
  await mise(['install']);
  await mise(['run', 'format']);
}

/** Check out only current main or the controller's recorded repair branch, never arbitrary PRs or the owner's worktree. */
export async function formatRevision(
  org: string,
  repo: string,
  sha: string,
  kind: RepairKind | 'ai',
  diagnostic = '',
  base?: string,
): Promise<FileEdit[]> {
  if (!/^[\w.-]+$/.test(org) || !/^[\w.-]+$/.test(repo) || !/^[a-f0-9]{40}$/.test(sha))
    throw new Error('Invalid repair target');
  if (base && kind === 'ai') throw new Error('AI cannot modify a verification branch');
  const ref = base ? repairBranch(base) : 'main';
  const root = await mkdtemp(join(tmpdir(), 'local-ci-heal-'));
  const dir = join(root, 'repo');
  const env = cleanEnvironment();
  env.GIT_CONFIG_GLOBAL = join(root, 'empty-git-config');
  const options = { cwd: root, env };
  try {
    // The token is used only for the read-only clone, in an ephemeral Git config environment.
    const token = process.env.GITHUB_TOKEN || (await command('gh', ['auth', 'token'], options)).trim();
    if (!token) throw new Error('No GitHub authentication for repair clone');
    await command(
      'git',
      [
        'clone',
        '--depth=1',
        '--branch',
        ref,
        '--no-tags',
        '--no-checkout',
        'https://github.com/' + org + '/' + repo + '.git',
        dir,
      ],
      {
        cwd: root,
        env: {
          ...env,
          GIT_CONFIG_COUNT: '1',
          GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
          GIT_CONFIG_VALUE_0: 'Authorization: Basic ' + Buffer.from('x-access-token:' + token).toString('base64'),
        },
      },
    );
    const work = { cwd: dir, env: { ...env, MISE_TRUSTED_CONFIG_PATHS: dir } };
    await command('git', ['config', 'core.autocrlf', 'false'], work);
    await command('git', ['config', 'core.longpaths', 'true'], work);
    await command('git', ['config', 'core.hooksPath', join(root, 'no-hooks')], work);
    if ((await command('git', ['rev-parse', 'HEAD'], work)).trim() !== sha)
      throw new Error('Repair revision moved before checkout');
    await command('git', ['checkout', '--detach', sha], work);
    if (kind === 'ai') {
      const tracked = (await command('git', ['ls-files', '-z'], work)).split('\0').filter(Boolean);
      const context = aiContext(diagnostic, tracked);
      const sources: { path: string; text: string }[] = [];
      for (const path of context.paths) {
        const local = join(dir, path);
        const info = await lstat(local);
        if (!info.isFile() || info.size > 32_000) continue;
        sources.push({ path, text: await readFile(local, 'utf8') });
      }
      // The model runs outside the checkout; it cannot read files or use tools.
      for (const edit of await askForPatch(sources, context.diagnostics, root, env))
        await writeFile(join(dir, edit.path), edit.text);
    } else await format(kind, work);
    await command('git', ['diff', '--check'], work);
    const status = (await command('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], work))
      .split('\0')
      .filter(Boolean);
    if (status.length > (kind === 'ai' ? 3 : 100)) throw new Error('Repair exceeds its file limit');
    const edits: FileEdit[] = [];
    for (const entry of status) {
      const path = entry.slice(3);
      if (!entry.startsWith(' M ') || !(kind === 'ai' ? aiPath(path) : repairablePath(path)))
        throw new Error('Repair touched an unsupported path or change type');
      const local = join(dir, path);
      const info = await lstat(local);
      if (!info.isFile() || info.size > 2_000_000) throw new Error('Repair is not a small regular source file');
      const stage = await command('git', ['ls-files', '--stage', '--', path], work);
      const mode = stage.startsWith('100755 ') ? '100755' : stage.startsWith('100644 ') ? '100644' : null;
      if (!mode) throw new Error('Repair changed a non-regular tracked file');
      const content = await readFile(local);
      edits.push({ path, content: content.toString('base64'), mode });
    }
    return edits;
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
