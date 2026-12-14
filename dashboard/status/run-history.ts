import { quotaLow } from './github-budget.ts';
import {
  keepDays,
  mergeRuns,
  readHistoryFile,
  type RunHistory,
  writeHistoryFile,
} from './run-history-file.ts';
import { addJobs } from './run-history-jobs.ts';
import { listFinishedRuns } from './run-history-runs.ts';

export { summarizeJobs } from './run-history-jobs.ts';
export { toHistoryRun } from './run-history-runs.ts';

const dayMs = 86_400_000;
const hourMs = 3_600_000;
const refreshMs = 10 * 60_000;
const recentDays = 3;

export type HistoryState = {
  history: RunHistory;
  refreshedAt: number | null;
  refreshing: boolean;
  error: string | null;
};

type Store = { state: HistoryState | null; refresh: Promise<void> | null };
// Next bundles this module for the page and for instrumentation, so both share one store.
const store: Store = ((globalThis as Record<symbol, Store | undefined>)[Symbol.for('local-ci.run-history')] ??= {
  state: null,
  refresh: null,
});

async function loaded(): Promise<HistoryState> {
  store.state ??= { history: await readHistoryFile(), refreshedAt: null, refreshing: false, error: null };
  return store.state;
}

/** The kept history at once. A refresh starts in the background when the last one is over 10 minutes old. */
export async function readRunHistory(): Promise<HistoryState> {
  const state = await loaded();
  if (!state.refreshedAt || Date.now() - state.refreshedAt > refreshMs) void refreshRunHistory();
  return state;
}

/** The built server refreshes at start and every 10 minutes, with no tab open. */
export function startRunHistory(): void {
  void refreshRunHistory();
  setInterval(() => void refreshRunHistory(), refreshMs).unref();
}

export function refreshRunHistory(): Promise<void> {
  store.refresh ??= (async () => {
    const state = await loaded();
    state.refreshing = true;
    try {
      const now = Date.now();
      // Agents share the token, so a low quota waits for the reset. The next refresh comes in 10 minutes.
      if (quotaLow(now)) return;
      const backfill = !state.history.backfilledAt;
      // The window starts on the hour, so its URLs repeat for an hour and an unchanged repo answers 304 for free.
      const hour = Math.floor(now / hourMs) * hourMs;
      const fresh = await listFinishedRuns(hour - (backfill ? keepDays : recentDays) * dayMs, hour + 2 * hourMs);
      const runs = mergeRuns(state.history.runs, fresh, now);
      await addJobs(runs, now);
      state.history = { backfilledAt: state.history.backfilledAt ?? new Date(now).toISOString(), runs };
      await writeHistoryFile(state.history);
      state.error = null;
    } catch (error) {
      state.error = error instanceof Error ? error.message : String(error);
    } finally {
      state.refreshedAt = Date.now();
      state.refreshing = false;
      store.refresh = null;
    }
  })();
  return store.refresh;
}
