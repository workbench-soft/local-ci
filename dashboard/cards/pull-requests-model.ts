import { formatDuration } from '@/status/durations';
import { formatAge, toneOfRun } from '@/status/headline';
import type { MyPullRequest } from '@/status/org-types';
import { activeStatuses } from '@/status/placement';
import { durationProgress } from '@/status/progress';
import { kindNames } from '@/status/runner-kind';
import type { RunRow } from './latest-runs-table';

export type PullRequestGroup = { pr: MyPullRequest; runs: RunRow[] };

export function groupPullRequests(prs: MyPullRequest[], runs: RunRow[]): PullRequestGroup[] {
  return prs.map((pr) => {
    const related = runs.filter(
      (run) =>
        run.repo === pr.repo &&
        (run.pullRequests.some((item) => item.number === pr.number) ||
          (!!pr.headBranch &&
            run.branch === pr.headBranch &&
            (run.headRepo ?? run.repo) === (pr.headRepo ?? `workbench-soft/${pr.repo}`))),
    );
    const latest = new Map<string, RunRow>();
    for (const run of related.toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)))
      if (!latest.has(run.workflow)) latest.set(run.workflow, run);
    return { pr, runs: [...latest.values()].sort((a, b) => a.workflow.localeCompare(b.workflow)) };
  });
}

export function pipelineEta(run: RunRow, now: number): string {
  if (run.place === 'waiting') return `Queued · ${formatAge(run.createdAt, now)}`;
  if (run.status === 'completed') return run.tookMs === null ? 'Finished' : `Took ${formatDuration(run.tookMs)}`;
  if (run.tookMs !== null && run.usual?.medianMs)
    return durationProgress(run.tookMs, run.usual.medianMs).time ?? 'Running';
  return `Started ${formatAge(run.startedAt ?? run.createdAt, now)}`;
}

export function pipelineLocation(run: RunRow & { runnerNames?: string[] }): string {
  if (run.runnerNames?.length) return run.runnerNames.join(', ');
  if (run.place === 'local') return 'This PC';
  const machines = run.machines
    .filter((kind) => kind !== 'other')
    .map((kind) => kindNames[kind])
    .join(', ');
  if (run.place === 'waiting') return `Waiting for ${machines || 'a runner'}`;
  if (run.place === 'done') return machines ? `Completed · ${machines}` : 'Completed';
  return machines || 'Runner pending';
}

export function pipelineSummary(runs: RunRow[]): string {
  const failed = runs.filter((run) => toneOfRun(run) === 'bad').length;
  const building = runs.filter((run) => run.status === 'in_progress').length;
  const waiting = runs.filter((run) => activeStatuses.has(run.status) && run.status !== 'in_progress').length;
  const passed = runs.filter((run) => run.conclusion === 'success').length;
  return (
    [
      failed && `${failed} failed`,
      building && `${building} building`,
      waiting && `${waiting} waiting`,
      passed && `${passed} passed`,
    ]
      .filter(Boolean)
      .join(' · ') || 'Checks not started'
  );
}
