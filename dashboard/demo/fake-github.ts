// Isolated demo responses: no real GitHub repos, jobs, or computers are accessed.
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { promisify } from 'node:util';
import { answer } from './fake-github-answer.ts';
import { org, folders } from './fake-github-env.ts';
import { runs, down } from './fake-github-state.ts';

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith('https://api.github.com')) return realFetch(input, init);
  // Any write, such as a cancel or a variable, stops here.
  if ((init?.method ?? 'GET') !== 'GET') return new Response(null, { status: 204 });
  const body = answer(url.slice('https://api.github.com'.length));
  // A workflow file comes back raw, as the contents API sends it.
  return typeof body === 'string' ? new Response(body) : Response.json(body);
}) as typeof fetch;

// `gh auth token` and the PowerShell read of the runner tasks and logs.
const snapshot = {
  tasks: folders.map((_, i) => ({
    name: `GitHub Actions runner (${org}${i ? ` ${i + 1}` : ''})`,
    state: down(i) ? 'Ready' : 'Running',
  })),
  logs: folders.map((folder, i) => ({
    folder,
    listener: !down(i),
    worker: i === 0 && runs.some((r) => r.status === 'in_progress'),
  })),
};
const fake = async (file: string) => ({
  stdout: file === 'powershell' ? JSON.stringify(snapshot) : file === 'gh' ? 'demo\n' : '',
  stderr: '',
});
const realExecFile = childProcess.execFile;
const execFile = ((file: string, ...rest: unknown[]) => {
  if (file !== 'powershell' && file !== 'gh') return (realExecFile as (...args: unknown[]) => unknown)(file, ...rest);
  const callback = rest.find((arg) => typeof arg === 'function') as ((...args: unknown[]) => void) | undefined;
  void fake(file).then(({ stdout, stderr }) => callback?.(null, stdout, stderr));
  return undefined;
}) as typeof childProcess.execFile;
Object.assign(execFile, { [promisify.custom]: fake });
childProcess.execFile = execFile;
syncBuiltinESMExports();
