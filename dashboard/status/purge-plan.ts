import { withDeadline } from './deadline.ts';

export type PlannedRun = Readonly<{ repo: string; runId: number }>;
type BatchResult = { purged: number; failed: number; failedIds: number[]; error: string | null };
export type PurgeProgress = {
  total: number;
  purged: number;
  failed: number;
  uncertain: number;
  remaining: number;
  error: string | null;
};

/** Copy the loaded selection now. Filters, refreshes and caller mutation cannot expand it. */
export function planPurge(runs: readonly { repo: string; id: number }[]): readonly PlannedRun[] {
  const unique = new Map(runs.map(({ repo, id }) => [`${repo}/${id}`, Object.freeze({ repo, runId: id })]));
  return Object.freeze([...unique.values()]);
}

export async function executePurge(
  plan: readonly PlannedRun[],
  purge: (batch: PlannedRun[]) => Promise<BatchResult>,
  signal: AbortSignal,
  progress: (state: PurgeProgress) => void,
  timeoutMs = 120_000,
): Promise<PurgeProgress> {
  const state: PurgeProgress = {
    total: plan.length,
    purged: 0,
    failed: 0,
    uncertain: 0,
    remaining: plan.length,
    error: null,
  };
  for (let start = 0; start < plan.length && !signal.aborted; start += 5) {
    const batch = plan.slice(start, start + 5);
    try {
      const result = await withDeadline(purge(batch), timeoutMs);
      state.purged += result.purged;
      state.failed += result.failed;
      state.error ??= result.error;
    } catch (error) {
      state.uncertain = batch.length;
      state.error = `${error instanceof Error ? error.message : String(error)} Refresh and check these runs before retrying; this batch may still finish.`;
    }
    state.remaining -= batch.length;
    progress({ ...state });
    if (state.uncertain) break;
  }
  return state;
}

export function purgeSummary(state: PurgeProgress): string {
  return `Purged ${state.purged} of ${state.total}. ${state.failed} failed; ${state.uncertain} unconfirmed; ${state.remaining} not attempted. ${state.error ?? ''}`.trim();
}
