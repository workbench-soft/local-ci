import { withDeadline } from './deadline.ts';

type Status = { ok: true; finished: boolean } | { ok: false; error: string };
type Timing = { timeoutMs: number; pollMs: number; now: () => number; sleep: (ms: number) => Promise<void> };
const defaults: Timing = {
  timeoutMs: 60_000,
  pollMs: 2_000,
  now: Date.now,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** Checks sequentially, with a deadline. A failed check never means cancellation completed. */
export async function waitForRun(
  check: () => Promise<Status>,
  signal: AbortSignal,
  timing = defaults,
): Promise<Status | null> {
  const deadline = timing.now() + timing.timeoutMs;
  try {
    while (!signal.aborted && timing.now() < deadline) {
      const result = await withDeadline(check(), Math.min(15_000, deadline - timing.now()));
      if (signal.aborted) return null;
      if (!result.ok || result.finished) return result;
      await timing.sleep(Math.min(timing.pollMs, deadline - timing.now()));
    }
    return signal.aborted
      ? null
      : { ok: false, error: 'GitHub has not confirmed that the run stopped. Check its status again.' };
  } catch (error) {
    return signal.aborted
      ? null
      : {
          ok: false,
          error: `Could not confirm the run stopped. ${error instanceof Error ? error.message : String(error)}`,
        };
  }
}
