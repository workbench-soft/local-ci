import type { HistoryRun } from './run-history-file.ts';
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

export function machineRows(runs: HistoryRun[]): MachineRow[] {
  const pairs = runs.flatMap((run) => (run.jobs?.kinds ?? []).map((kind) => ({ kind, run })));
  return [...groupBy(pairs, (pair) => pair.kind).values()]
    .map((group) => {
      const list = group.map((pair) => pair.run);
      return {
        kind: group[0].kind,
        runs: list.length,
        failed: list.filter((run) => outcomeOf(run) === 'failure').length,
        build: percentile(numbers(list.map(buildMs)), 0.5),
        wait: percentile(numbers(list.map((run) => run.jobs?.waitMs)), 0.5),
      };
    })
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
