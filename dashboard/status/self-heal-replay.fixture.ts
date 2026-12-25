import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanEnvironment } from './self-heal-format-command.ts';
import { readEdits, type FileEdit } from './self-heal-format-files.ts';
import { format } from './self-heal-format-tools.ts';

export const sha = (letter: string) => letter.repeat(40);
const checksYaml = Buffer.from('on:\n  workflow_dispatch:\n').toString('base64');
const workflow = { id: 7, name: 'Checks', path: '.github/workflows/checks.yml', state: 'active' };
const job = { id: 70, name: 'lint', conclusion: 'failure', steps: [{ name: 'format', conclusion: 'failure' }] };

/** A repo in memory with one failed Checks run on main. It keeps each write the controller sends. */
export function fakeGitHub() {
  const github = { main: sha('a'), writes: [] as string[], blobs: [] as string[] };
  const run = { id: 5, workflow_id: 7, head_sha: sha('a'), head_branch: 'main', event: 'push' };
  const failed = { ...run, status: 'completed', conclusion: 'failure', run_attempt: 1, html_url: 'run-5' };
  const answers: [RegExp, () => unknown][] = [
    [/\/git\/ref\/heads\/main$/, () => ({ object: { sha: github.main } })],
    [/\/actions\/workflows\?/, () => ({ workflows: [workflow] })],
    [/\/contents\//, () => ({ content: checksYaml })],
    [/\/workflows\/7\/runs\?head_sha=a+&branch=main/, () => ({ workflow_runs: [failed] })],
    [/\/workflows\/7\/runs\?/, () => ({ workflow_runs: [] })],
    [/\/actions\/runs\/5\/jobs/, () => ({ jobs: [job], total_count: 1 })],
    [/\/git\/commits\//, () => ({ tree: { sha: sha('b') } })],
    [/\/git\/(?:blobs|trees|commits)$/, () => ({ sha: sha('c') })],
    [/\/pulls$/, () => ({ number: 9 })],
    [/\/pulls\/9\/merge$/, () => ({ merged: true, sha: (github.main = sha('d')) })],
  ];
  const call = async (path: string, method = 'GET', _extra = {}, body?: { content?: string }) => {
    if (path.endsWith('/logs')) return new Response('oxfmt --check\nFormat issues found in above 1 files.');
    if (method !== 'GET') github.writes.push(`${method} ${path.replace(/^\/repos\/[^/]+\/[^/]+/, '')}`);
    if (body?.content) github.blobs.push(Buffer.from(body.content, 'base64').toString('utf8'));
    const answer = answers.find(([pattern]) => pattern.test(path))?.[1] ?? (() => ({}));
    return Response.json(answer());
  };
  return { github, call };
}

/** The failed run, as the org scan reports it. */
export const failedRun = () => ({
  id: 5,
  repo: 'demo',
  workflow: 'Checks',
  workflowId: 7,
  title: 'x',
  branch: 'main',
  headSha: sha('a'),
  event: 'push',
  status: 'completed',
  conclusion: 'failure',
  url: 'run-5',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  jobs: [{ id: 70, name: 'lint', conclusion: 'failure', failedStep: 'format' }],
});

/** Runs the real pinned formatter on a badly formatted file in a throwaway Git repo. */
export async function repairInRealRepo(): Promise<FileEdit[]> {
  const cwd = mkdtempSync(join(tmpdir(), 'local-ci-heal-test-'));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd });
  try {
    git('init', '--quiet');
    git('config', 'core.autocrlf', 'false');
    writeFileSync(join(cwd, 'mise.toml'), '[tools]\nnode = "24"\n"npm:oxfmt" = "0.75.0"\n');
    writeFileSync(join(cwd, 'a.ts'), 'export   const a={b:1}\n');
    git('add', '.');
    git('commit', '--quiet', '--no-verify', '-m', 'base');
    const work = { cwd, env: { ...cleanEnvironment(), MISE_TRUSTED_CONFIG_PATHS: cwd } };
    await format('oxfmt', work);
    return await readEdits('oxfmt', work);
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}
