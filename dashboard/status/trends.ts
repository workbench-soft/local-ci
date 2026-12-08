import type { HistoryRun } from './run-history-file.ts';
import type { RunnerKind } from './runner-kind.ts';
import { indexTrendDays } from './trend-days.ts';
import { buildMs, dayKey, numbers, outcomeOf, spread, totals } from './trend-metrics.ts';
import { machineRows, stepRows, workflowRows } from './trend-rows.ts';

export { buildMs, dayKey, outcomeOf, percentile } from './trend-metrics.ts';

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

function trendDayKeys(now: number, days: number, offset = 0): string[] {
  const date = new Date(now);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (days - 1 - i + offset), 12);
    return dayKey(day.getTime());
  });
}

/** The machine card needs only its rows, not the charts or other Trends tables. */
export function computeMachineTrends(all: HistoryRun[], now: number, days: number): MachineRow[] {
  const keys = new Set(trendDayKeys(now, days));
  return machineRows(
    all.filter((run) => run.jobs?.kinds?.length && outcomeOf(run) && keys.has(dayKey(Date.parse(run.createdAt)))),
  );
}

/** The numbers of the Trends tab for the last `days` days, optionally for one repo. */
export function computeTrends(
  all: HistoryRun[],
  options: { now: number; days: number; repo?: string | null; coveredFrom?: number | null },
): Trends {
  const counted = all.filter((run) => outcomeOf(run) && (!options.repo || run.repo === options.repo));
  const keys = trendDayKeys(options.now, options.days);
  const beforeKeys = trendDayKeys(options.now, options.days, options.days);
  // The period before shows only when the history reaches back that far.
  const covered = options.coveredFrom != null && options.coveredFrom <= Date.parse(`${beforeKeys[0]}T00:00:00`);
  const { inPeriod, earlier, byDay } = indexTrendDays(counted, keys, covered ? beforeKeys : []);
  // A period before the first run of the org has nothing to compare with.
  const before = earlier.length ? totals(earlier) : null;
  return {
    days: keys.map((key) => {
      const runs = byDay.get(key) ?? [];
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
