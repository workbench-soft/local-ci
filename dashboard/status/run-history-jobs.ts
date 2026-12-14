import { quotaLow } from './github-budget.ts';
import { getJson } from './org-status.ts';
import { localRunnerNames } from './placement.ts';
import type { HistoryRun, RunJobsSummary } from './run-history-file.ts';
import { kindsOfRun } from './runner-kind.ts';
import { orgName } from './settings.ts';
import { readThisPc } from './this-pc.ts';

const dayMs = 86_400_000;
const jobsDays = 14;
const jobsPerRefresh = 10;
const failed = new Set(['failure', 'timed_out', 'startup_failure']);

type ApiJob = {
  name: string;
  conclusion: string | null;
  runner_name: string | null;
  labels: string[];
  started_at: string | null;
  html_url: string;
  steps?: { name: string; conclusion: string | null }[];
};

// A finished attempt keeps its jobs, so each run's jobs are read once. Newest runs go first.
export async function addJobs(runs: HistoryRun[], now: number): Promise<void> {
  const cutoff = now - jobsDays * dayMs;
  const todo = runs.filter((run) => !run.jobs && Date.parse(run.createdAt) >= cutoff).slice(0, jobsPerRefresh);
  if (!todo.length || quotaLow(now, 0.5)) return; // The Trends tab waits below half the hour's quota.
  const local = localRunnerNames(await readThisPc());
  for (let i = 0; i < todo.length; i += 10)
    await Promise.all(
      todo.slice(i, i + 10).map(async (run) => {
        try {
          const { jobs } = await getJson<{ jobs: ApiJob[] }>(
            `/repos/${orgName}/${run.repo}/actions/runs/${run.id}/attempts/${run.attempt}/jobs?per_page=100`,
          );
          run.jobs = summarizeJobs(jobs, run.attempt === 1 ? run.createdAt : run.startedAt, local);
        } catch {
          // The next refresh tries this run again.
        }
      }),
    );
}

/** The wait counts from queuedAt, the push or the rerun, to the start of the first job. */
export function summarizeJobs(jobs: ApiJob[], queuedAt: string | null, local: Set<string>): RunJobsSummary {
  const job = jobs.find((item) => failed.has(item.conclusion ?? ''));
  const starts = jobs.map((item) => (item.started_at ? Date.parse(item.started_at) : NaN)).filter(Number.isFinite);
  const first = starts.length ? Math.min(...starts) : null;
  return {
    kinds: kindsOfRun(
      jobs
        .filter((item) => item.runner_name || item.started_at)
        .map((item) => ({ runnerName: item.runner_name || null, labels: item.labels })),
      local,
    ),
    failedJob: job?.name ?? null,
    failedStep: job?.steps?.find((step) => failed.has(step.conclusion ?? ''))?.name ?? null,
    failedUrl: job?.html_url ?? null,
    waitMs: first !== null && queuedAt ? Math.max(0, first - Date.parse(queuedAt)) : null,
  };
}
