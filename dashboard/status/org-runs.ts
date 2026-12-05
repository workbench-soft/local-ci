import type { MyPullRequest, WorkflowRun } from './org-types.ts';
import type { ApiRun } from './org-api-types.ts';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getJson } from './github-api.ts';

const exec = promisify(execFile);
import { activeStatuses } from './placement.ts';
import { activeRunJobs, finishedRunJobs } from './run-jobs.ts';
import { addTypicalTimes } from './run-times.ts';
import { pickRuns } from './run-selection.ts';
import { runHeadSha } from './run-target.ts';
import { orgName } from './settings.ts';

const runsRead = 30;

export async function listLatestRuns(): Promise<WorkflowRun[]> {
  const repos: { full_name: string; archived: boolean }[] = [];
  for (let page = 1; ; page++) {
    const batch = await getJson<{ full_name: string; archived: boolean }[]>(
      `/orgs/${orgName}/repos?per_page=100&sort=pushed&page=${page}`,
    );
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const perRepo = await Promise.allSettled(
    repos.filter((repo) => !repo.archived).map((repo) => listRepoRuns(repo.full_name)),
  );
  // One repo that GitHub refuses, say with Actions turned off, drops out alone.
  return perRepo.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}

async function listRepoRuns(fullName: string): Promise<WorkflowRun[]> {
  const { workflow_runs } = await getJson<{ workflow_runs: ApiRun[] }>(
    `/repos/${fullName}/actions/runs?per_page=${runsRead}`,
  );
  const repo = fullName.split('/')[1];
  const runs = await Promise.all(
    pickRuns(workflow_runs).map(async (run) => ({
      id: run.id,
      repo,
      workflow: run.name,
      workflowId: run.workflow_id,
      title: run.display_title,
      branch: run.head_branch,
      headSha: runHeadSha(run),
      event: run.event,
      headRepo: run.head_repository?.full_name,
      status: run.status,
      conclusion: run.conclusion,
      createdAt: run.created_at,
      startedAt: run.run_started_at ?? null,
      updatedAt: run.updated_at,
      url: run.html_url,
      branchUrl: `https://github.com/${fullName}/tree/${run.head_branch.split('/').map(encodeURIComponent).join('/')}`,
      pullRequests: (run.pull_requests ?? []).map(({ number, head }) => ({
        number,
        url: `https://github.com/${fullName}/pull/${number}`,
        headRepo: head?.repo?.full_name,
      })),
      // Every run needs its jobs, since only they tell which machine built it. A finished run's jobs read once.
      jobs: activeStatuses.has(run.status)
        ? await activeRunJobs(fullName, run)
        : await finishedRunJobs(fullName, run.id, run.run_attempt),
    })),
  );
  await addTypicalTimes(fullName, runs);
  return runs;
}

type ApiPullRequest = {
  number: number;
  title: string;
  html_url: string;
  updated_at: string;
  repository_url: string;
};

type GraphPullRequest = {
  number: number;
  title: string;
  url: string;
  updatedAt: string;
  headRefName: string;
  headRepository?: { nameWithOwner?: string } | null;
  baseRepository?: { name?: string } | null;
};

/** Open PRs authored by the signed-in GitHub account, including fork branch identity. */
export async function listMyPullRequests(): Promise<MyPullRequest[]> {
  let login = '';
  try {
    const { stdout } = await exec('gh', ['api', 'user', '--jq', '.login'], {
      encoding: 'utf8', timeout: 10_000, windowsHide: true,
      env: { ...process.env, GH_PAGER: 'cat' },
    });
    login = stdout.trim();
  } catch {
    login = (await getJson<{ login: string }>('/user')).login;
  }
  if (!login) throw new Error('Could not identify the signed-in GitHub account');
  const q = `org:${orgName} is:pr is:open author:${login}`;
  const graph = 'query($q: String!) { search(query: $q, type: ISSUE, first: 100) { nodes { ... on PullRequest { number title url updatedAt headRefName headRepository { nameWithOwner } baseRepository { name } } } } }';
  try {
    const { stdout } = await exec('gh', [
      'api', 'graphql', '-f', `query=${graph}`, '-F', `q=${q}`,
    ], {
      encoding: 'utf8', timeout: 20_000, windowsHide: true,
      env: { ...process.env, GH_PAGER: 'cat' },
    });
    const result = JSON.parse(stdout) as { data?: { search?: { nodes?: GraphPullRequest[] } } };
    return (result.data?.search?.nodes ?? []).flatMap((pr) => {
      const repo = pr.baseRepository?.name;
      return repo ? [{
        repo, number: pr.number, title: pr.title, url: pr.url, updatedAt: pr.updatedAt,
        headBranch: pr.headRefName, headRepo: pr.headRepository?.nameWithOwner ?? `${orgName}/${repo}`,
      }] : [];
    });
  } catch {
    const query = new URLSearchParams({ q, per_page: '100', sort: 'updated', order: 'desc' });
    const { items } = await getJson<{ items: ApiPullRequest[] }>(`/search/issues?${query}`);
    return items.flatMap((item) => {
      const repo = item.repository_url.split('/').at(-1);
      return repo ? [{
        repo, number: item.number, title: item.title, url: item.html_url, updatedAt: item.updated_at,
      }] : [];
    });
  }
}
