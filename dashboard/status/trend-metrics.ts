import type { HistoryRun } from './run-history-file.ts';
import type { Outcome, PeriodTotals, Spread } from './trends.ts';

const failedResults = new Set(['failure', 'timed_out', 'startup_failure']);

/** A skipped run built nothing, such as a release the gate held, so it stays out of every count. */
export function outcomeOf(run: Pick<HistoryRun, 'conclusion'>): Outcome | null {
  if (run.conclusion === 'success') return 'success';
  if (failedResults.has(run.conclusion ?? '')) return 'failure';
  if (run.conclusion === 'cancelled') return 'cancelled';
  return null;
}

/** The nearest rank percentile, or null for an empty list. */
export function percentile(values: number[], share: number): number | null {
  return sortedPercentile(
    [...values].sort((a, b) => a - b),
    share,
  );
}

function sortedPercentile(sorted: number[], share: number): number | null {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(share * sorted.length) - 1))];
}

export function spread(values: number[]): Spread {
  const sorted = [...values].sort((a, b) => a - b);
  return { median: sortedPercentile(sorted, 0.5), p90: sortedPercentile(sorted, 0.9) };
}

/** The day of a time on this PC's clock, as 2026-11-13. */
export function dayKey(time: number): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** A failed run stops early, so only a successful run counts toward the build time. */
export function buildMs(run: HistoryRun): number | null {
  if (run.conclusion !== 'success' || !run.startedAt) return null;
  return Math.max(0, Date.parse(run.endedAt) - Date.parse(run.startedAt));
}

export const numbers = (values: (number | null | undefined)[]) =>
  values.filter((value): value is number => value != null);

export function totals(runs: HistoryRun[]): PeriodTotals {
  const failed = runs.filter((run) => outcomeOf(run) === 'failure').length;
  const passed = runs.filter((run) => outcomeOf(run) === 'success').length;
  return {
    runs: runs.length,
    // A cancelled run is mostly a newer push, so it counts neither way.
    failRate: failed + passed ? failed / (failed + passed) : null,
    build: percentile(numbers(runs.map(buildMs)), 0.5),
    wait: percentile(numbers(runs.map((run) => run.jobs?.waitMs)), 0.5),
  };
}
