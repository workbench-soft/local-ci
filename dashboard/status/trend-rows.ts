import type { HistoryRun } from './run-history-file.ts';
import type { RunnerKind } from './runner-kind.ts';
import { groupBy } from './trend-groups.ts';
import { buildMs, numbers, outcomeOf, percentile, spread } from './trend-metrics.ts';
import type { MachineRow, StepRow, WorkflowRow } from './trends.ts';

export function workflowRows(runs: HistoryRun[]): WorkflowRow[] {
  return [...groupBy(runs, (run) => `${run.repo}\n${run.workflow}`).values()]
    .map((group) => ({
      repo: group[0].repo,
      workflow: group[0].workflow,
      runs: group.length,
      failed: group.filter((run) => outcomeOf(run) === 'failure').length,
      build: spread(numbers(group.map(buildMs))),
      lastFailUrl: group.find((run) => outcomeOf(run) === 'failure')?.url ?? null,
    }))
    .sort((a, b) => b.failed - a.failed || b.runs - a.runs)
    .slice(0, 20);
}

type MachineSamples = { runs: number; failed: number; build: number[]; wait: number[] };

export function machineRows(runs: HistoryRun[]): MachineRow[] {
  const groups = new Map<RunnerKind, MachineSamples>();
  for (const run of runs) {
    const jobs = run.jobs;
    if (!jobs?.kinds?.length) continue;
    const failed = outcomeOf(run) === 'failure' ? 1 : 0;
    const build = buildMs(run);
    const wait = jobs.waitMs;
    for (const kind of jobs.kinds) {
      let group = groups.get(kind);
      if (!group) {
        group = { runs: 0, failed: 0, build: [], wait: [] };
        groups.set(kind, group);
      }
      group.runs++;
      group.failed += failed;
      if (build !== null) group.build.push(build);
      if (wait != null) group.wait.push(wait);
    }
  }
  return [...groups]
    .map(([kind, group]) => ({
      kind,
      runs: group.runs,
      failed: group.failed,
      build: percentile(group.build, 0.5),
      wait: percentile(group.wait, 0.5),
    }))
    .sort((a, b) => b.runs - a.runs);
}

export function stepRows(runs: HistoryRun[]): StepRow[] {
  const failedRuns = runs.filter((run) => outcomeOf(run) === 'failure' && run.jobs?.failedJob);
  // Runs come newest first, so the first run of a group is its last failure.
  return [
    ...groupBy(failedRuns, (run) => `${run.repo}\n${run.jobs?.failedJob}\n${run.jobs?.failedStep ?? ''}`).values(),
  ]
    .map((group) => ({
      repo: group[0].repo,
      job: group[0].jobs?.failedJob ?? '',
      step: group[0].jobs?.failedStep ?? '',
      count: group.length,
      lastAt: group[0].createdAt,
      lastUrl: group[0].jobs?.failedUrl ?? group[0].url,
    }))
    .sort((a, b) => b.count - a.count || Date.parse(b.lastAt) - Date.parse(a.lastAt))
    .slice(0, 10);
}
