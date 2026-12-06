import { lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { askForPatch, syntheticAiProbe } from './self-heal-ai.ts';
import { aiContext, aiPath, isTestPath, mentionsPath, type Source } from './self-heal-ai-context.ts';
import { repairablePath, type RepairKind } from './self-heal-policy.ts';
import { shellRepairPath } from './self-heal-tools.ts';
import { cleanEnvironment, command, type Options } from './self-heal-format-command.ts';

export type FileEdit = { path: string; content: string; mode: '100644' | '100755' };

export async function applyAi(diagnostic: string, root: string, work: Options, env: NodeJS.ProcessEnv) {
  const dir = work.cwd;
  const tracked = (await command('git', ['ls-files', '-z'], work)).split('\0').filter(Boolean);
  const testFiles: Source[] = [];
  for (const path of tracked
    .filter(isTestPath)
    .filter((file) => mentionsPath(diagnostic, file))
    .slice(0, 2)) {
    try {
      const local = join(dir, path);
      const info = await lstat(local);
      if (info.isFile() && info.size <= 12_000) testFiles.push({ path, text: await readFile(local, 'utf8') });
    } catch {
      // A removed or unreadable test is not a reason to widen the AI context.
    }
  }
  const context = aiContext(diagnostic, tracked, testFiles);
  const sources: Source[] = [];
  for (const path of context.paths) {
    const local = join(dir, path);
    const info = await lstat(local);
    if (!info.isFile() || info.size > 32_000) continue;
    sources.push({ path, text: await readFile(local, 'utf8') });
  }
  // The model runs outside the checkout; it cannot read files or use tools.
  for (const edit of await askForPatch(sources, context.diagnostics, root, env, context.tests))
    await writeFile(join(dir, edit.path), edit.text);
}

export async function readEdits(kind: RepairKind | 'ai', work: Options): Promise<FileEdit[]> {
  const dir = work.cwd;
  await command('git', ['diff', '--check'], work);
  const status = (await command('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], work))
    .split('\0')
    .filter(Boolean);
  if (status.length > (kind === 'ai' ? 3 : 100)) throw new Error('Repair exceeds its file limit');
  const edits: FileEdit[] = [];
  for (const entry of status) {
    const path = entry.slice(3);
    if (
      !entry.startsWith(' M ') ||
      !(kind === 'ai' ? aiPath(path) : kind === 'shfmt' ? shellRepairPath(path) : repairablePath(path))
    )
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
}

export async function probeAiRepair(): Promise<boolean> {
  const dir = await mkdtemp(join(tmpdir(), 'local-ci-ai-probe-'));
  try {
    return await syntheticAiProbe(dir, cleanEnvironment());
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
