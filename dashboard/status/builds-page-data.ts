import { temporaryRunner } from './temporary-runner';
import { cookies } from 'next/headers';
import { readCancels } from './cancel-log';
import { cachedMyPullRequests } from './org-pull-requests';
import type { MyPullRequest } from './org-types';
import { fetchOrgStatus, failureOf } from './org-status';
import { readThisPc, readRunnerCount } from './this-pc';
import { readHealingSnapshot } from './self-heal-view';
import { readRunHistory } from './run-history';
import { machineCookie, machineOf, touches } from './machine-filter';
import { idleWhileQueued, liveJobs, localRunnerNames, placeOfRun } from './placement';
import { kindsOfRun } from './runner-kind';
import { releasesByRun } from './releases';
import { statsKey, workflowStats, recentFailRate } from './run-stats';
import { runDuration } from './durations';
import { problemsOf } from './verdict';
import { computeMachineTrends } from './trends';
import type { RunRow } from '@/cards/latest-runs-table';

export type Query = Record<string, string | string[] | undefined>;

/** Fetch independent sources in parallel and calculate one consistent page snapshot. */
export async function buildPageData(params: Promise<Query>) {
  const [query, pc, org, count, cancels, jar, healing, history, prs] = await Promise.all([
    params,
    readThisPc(),
    fetchOrgStatus({ viewer: true }),
    readRunnerCount(),
    readCancels(),
    cookies(),
    readHealingSnapshot(),
    readRunHistory(),
    cachedMyPullRequests()
      .then((items) => ({ items, error: null }))
      .catch((error: unknown) => ({ items: [] as MyPullRequest[], error: String(error) })),
  ]);
  const machine = machineOf(query.machine, jar.get(machineCookie)?.value);
  const now = Date.now();
  const local = localRunnerNames(pc);
  const temporary = await temporaryRunner();
  if (temporary) local.add(temporary);
  const allRuns = org.ok ? org.runs : [];
  const allLive = liveJobs(allRuns, local);
  const stuck = idleWhileQueued(org.ok ? org.runners : null, local, allLive, now);
  const problems = problemsOf(pc, org, allLive, stuck, now, healing);
  const stats = workflowStats(history.history.runs, now);
  const releaseOf = releasesByRun(allRuns, org.ok ? org.releases : []);
  const rows: RunRow[] = allRuns.map((run) => {
    const { jobs, updatedAt, ...row } = run;
    return {
      ...row,
      tookMs: runDuration(run, now),
      runnerNames: [
        ...new Set(jobs.flatMap((j) => (j.runnerName && j.status === 'in_progress' ? [j.runnerName] : []))),
      ],
      place: placeOfRun(run, local),
      release: releaseOf.get(run.id) ?? null,
      failure: failureOf(run),
      machines: kindsOfRun(jobs, local),
      cancellation: cancels.get(run.id) ?? null,
      usual: stats.get(statsKey(run.repo, run.workflow)) ?? null,
    };
  });
  const filtered = history.history.runs.filter((run) => touches(run.jobs?.kinds, machine));
  const trendHistory = { ...history, history: { ...history.history, runs: filtered } };
  return {
    query,
    pc,
    org,
    count,
    cancels,
    healing,
    machine,
    now,
    allLive,
    problems,
    rows,
    history: trendHistory,
    failRate: recentFailRate(filtered, now),
    machines: computeMachineTrends(filtered, now, 14),
    pullRequests: prs.items,
    pullRequestsError: prs.error,
    trendDays: [7, 30, 90].includes(Number(query.days)) ? Number(query.days) : 30,
    trendRepo: typeof query.repo === 'string' && query.repo ? query.repo : null,
  };
}
