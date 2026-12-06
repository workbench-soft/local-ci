import type { HistoryRun } from './run-history-file.ts';
import { dayKey } from './trend-metrics.ts';

/** Parse each run's date once, keeping the original order in both periods. */
export function indexTrendDays(counted: HistoryRun[], keys: string[], beforeKeys: string[]) {
  const currentKeys = new Set(keys);
  const previousKeys = new Set(beforeKeys);
  const inPeriod: HistoryRun[] = [];
  const earlier: HistoryRun[] = [];
  const byDay = new Map<string, HistoryRun[]>();
  for (const run of counted) {
    const key = dayKey(Date.parse(run.createdAt));
    if (currentKeys.has(key)) {
      inPeriod.push(run);
      const group = byDay.get(key);
      if (group) group.push(run);
      else byDay.set(key, [run]);
    }
    if (previousKeys.has(key)) earlier.push(run);
  }
  return { inPeriod, earlier, byDay };
}
