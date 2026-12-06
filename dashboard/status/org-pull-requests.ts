import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { MyPullRequest } from './org-types.ts';
import { getJson } from './github-api.ts';
import { orgName } from './settings.ts';

type ApiPull = {
  number: number;
  title: string;
  html_url: string;
  updated_at: string;
  repository_url: string;
};
const exec = promisify(execFile);
let cachedUser: { login: string; expires: number } | null = null;

export function explicitPrAuthor(value: string | undefined): string | null {
  if (value === undefined || !value.trim()) return null;
  const login = value.trim();
  if (!/^[A-Za-z0-9-]{1,39}$/.test(login) || login.startsWith('-') || login.endsWith('-'))
    throw new Error('Invalid LOCALCI_PR_AUTHOR; enter a GitHub username');
  return login;
}

async function currentLogin(): Promise<string> {
  const configured = explicitPrAuthor(process.env.LOCALCI_PR_AUTHOR);
  if (configured) return configured;
  if (cachedUser && cachedUser.expires > Date.now()) return cachedUser.login;
  let login = '';
  try {
    const { stdout } = await exec('gh', ['api', 'user', '--jq', '.login'], {
      encoding: 'utf8',
      timeout: 10_000,
      windowsHide: true,
      env: { ...process.env, GH_PAGER: 'cat' },
    });
    login = stdout.trim();
  } catch {
    login = (await getJson<{ login: string }>('/user')).login;
  }
  if (!/^[A-Za-z0-9-]{1,39}$/.test(login)) throw new Error('Cannot identify the signed-in GitHub account');
  cachedUser = { login, expires: Date.now() + 5 * 60_000 };
  return login;
}

/** Read only the first page of recently updated open PRs owned by the signed-in user. */
export async function listMyPullRequests(): Promise<MyPullRequest[]> {
  const login = await currentLogin();
  const query = new URLSearchParams({
    q: `org:${orgName} is:pr is:open author:${login}`,
    per_page: '100',
    sort: 'updated',
    order: 'desc',
  });
  const { items } = await getJson<{ items: ApiPull[] }>(`/search/issues?${query}`);
  if (!Array.isArray(items)) throw new Error('GitHub did not return PR results');
  return items.flatMap((item) => {
    const repo = item.repository_url?.split('/').at(-1);
    return repo
      ? [
          {
            repo,
            number: item.number,
            title: item.title,
            url: item.html_url,
            updatedAt: item.updated_at,
          },
        ]
      : [];
  });
}

let cached: { at: number; promise: Promise<MyPullRequest[]> } | null = null;

/** Open PRs are visible only on a browser page, not during the 10-second stop sweep. */
export function cachedMyPullRequests(): Promise<MyPullRequest[]> {
  const now = Date.now();
  if (cached && now - cached.at < 20_000) return cached.promise;
  const promise = listMyPullRequests();
  cached = { at: now, promise };
  void promise.catch(() => {
    if (cached?.promise === promise) cached = null;
  });
  return promise;
}
