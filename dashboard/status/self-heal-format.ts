import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repairBranch, type RepairKind } from './self-heal-policy.ts';
import { cleanEnvironment, command } from './self-heal-format-command.ts';
import { format } from './self-heal-format-tools.ts';
import { applyAi, readEdits, type FileEdit } from './self-heal-format-files.ts';

export { probeAiRepair, type FileEdit } from './self-heal-format-files.ts';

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
    if (kind === 'ai') await applyAi(diagnostic, root, work, env);
    else await format(kind, work);
    return await readEdits(kind, work);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
