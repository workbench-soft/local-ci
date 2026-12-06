import type { HistoryRun } from './run-history-file.ts';
import type { RunnerKind } from './runner-kind.ts';
import { buildMs, dayKey, numbers, outcomeOf, spread, totals } from './trend-metrics.ts';
import { machineRows, stepRows, workflowRows } from './trend-rows.ts';

export { buildMs, dayKey, outcomeOf, percentile } from './trend-metrics.ts';

const dayMs = 86_400_000;

export type Outcome = 'success' | 'failure' | 'cancelled';
export type Spread = { median: number | null; p90: number | null };
export type TrendDay = {
  key: string;
  success: number;
  failure: number;
  cancelled: number;
  build: Spread;
  wait: Spread;
};
export type PeriodTotals = { runs: number; failRate: number | null; build: number | null; wait: number | null };
export type WorkflowRow = {
  repo: string;
  workflow: string;
  runs: number;
  failed: number;
  build: Spread;
  lastFailUrl: string | null;
};
export type MachineRow = { kind: RunnerKind; runs: number; failed: number; build: number | null; wait: number | null };
export type StepRow = { repo: string; job: string; step: string; count: number; lastAt: string; lastUrl: string };
export type Trends = {
  days: TrendDay[];
  now: PeriodTotals;
  before: PeriodTotals | null;
  workflows: WorkflowRow[];
  machines: MachineRow[];
  steps: StepRow[];
  repos: string[];
};

/** The numbers of the Trends tab for the last `days` days, optionally for one repo. */
export function computeTrends(
  all: HistoryRun[],
  options: { now: number; days: number; repo?: string | null; coveredFrom?: number | null },
): Trends {
  const counted = all.filter((run) => outcomeOf(run) && (!options.repo || run.repo === options.repo));
  const keys = Array.from({ length: options.days }, (_, i) => dayKey(options.now - (options.days - 1 - i) * dayMs));
  const inPeriod = counted.filter((run) => keys.includes(dayKey(Date.parse(run.createdAt))));
  const beforeKeys = keys.map((_, i) => dayKey(options.now - (options.days * 2 - 1 - i) * dayMs));
  // The period before shows only when the history reaches back that far.
  const earlier =
    options.coveredFrom != null && options.coveredFrom <= Date.parse(`${beforeKeys[0]}T00:00:00`)
      ? totals(counted.filter((run) => beforeKeys.includes(dayKey(Date.parse(run.createdAt)))))
      : null;
  // A period before the first run of the org has nothing to compare with.
  const before = earlier?.runs ? earlier : null;
  return {
    days: keys.map((key) => {
      const runs = inPeriod.filter((run) => dayKey(Date.parse(run.createdAt)) === key);
      const count = (outcome: Outcome) => runs.filter((run) => outcomeOf(run) === outcome).length;
      return {
        key,
        success: count('success'),
        failure: count('failure'),
        cancelled: count('cancelled'),
        build: spread(numbers(runs.map(buildMs))),
        wait: spread(numbers(runs.map((run) => run.jobs?.waitMs))),
      };
    }),
    now: totals(inPeriod),
    before,
    workflows: workflowRows(inPeriod),
    machines: machineRows(inPeriod),
    steps: stepRows(inPeriod),
    repos: [...new Set(all.map((run) => run.repo))].sort(),
  };
}
