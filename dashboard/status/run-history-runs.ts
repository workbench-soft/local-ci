import { getJson } from './org-status.ts';
import type { HistoryRun } from './run-history-file.ts';
import { orgName } from './settings.ts';

const dayMs = 86_400_000;
const pagesPerRepo = 10;

type ApiRun = {
  id: number;
  name: string;
  head_branch: string;
  event: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  run_started_at?: string;
  run_attempt?: number;
  updated_at: string;
  html_url: string;
};

export async function listFinishedRuns(from: number, to: number): Promise<HistoryRun[]> {
  const repos = await getJson<{ name: string; archived: boolean }[]>(`/orgs/${orgName}/repos?per_page=100&sort=pushed`);
  const perRepo = await Promise.allSettled(
    repos.filter((repo) => !repo.archived).map((repo) => listWeeks(repo.name, from, to)),
  );
  // A repo with Actions turned off drops out alone.
  return perRepo.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}

async function listWeeks(repo: string, from: number, to: number): Promise<HistoryRun[]> {
  const runs: HistoryRun[] = [];
  for (let start = from; start < to; start += 7 * dayMs)
    runs.push(...(await listRepo(repo, start, Math.min(to, start + 7 * dayMs))));
  return runs;
}

// GitHub answers a filtered list with 1000 runs at most, so a full window splits in two.
async function listRepo(repo: string, from: number, to: number): Promise<HistoryRun[]> {
  const created = `${new Date(from).toISOString()}..${new Date(to).toISOString()}`;
  const found: ApiRun[] = [];
  for (let page = 1; page <= pagesPerRepo; page++) {
    const { workflow_runs } = await getJson<{ workflow_runs: ApiRun[] }>(
      `/repos/${orgName}/${repo}/actions/runs?created=${encodeURIComponent(created)}&per_page=100&page=${page}`,
    );
    found.push(...workflow_runs);
    if (workflow_runs.length < 100) break;
  }
  if (found.length >= pagesPerRepo * 100 && to - from > 3_600_000) {
    const middle = Math.round((from + to) / 2);
    return [...(await listRepo(repo, from, middle)), ...(await listRepo(repo, middle, to))];
  }
  return found.filter((run) => run.status === 'completed').map((run) => toHistoryRun(repo, run));
}

export function toHistoryRun(repo: string, run: ApiRun): HistoryRun {
  return {
    id: run.id,
    attempt: run.run_attempt ?? 1,
    repo,
    workflow: run.name,
    branch: run.head_branch,
    event: run.event,
    conclusion: run.conclusion,
    createdAt: run.created_at,
    startedAt: run.run_started_at ?? null,
    endedAt: run.updated_at,
    url: run.html_url,
  };
}
