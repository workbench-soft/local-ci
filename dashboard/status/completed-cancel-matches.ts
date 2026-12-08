import type { WorkflowRun } from './org-status.ts';

type CompletedRun = Pick<WorkflowRun, 'id' | 'headSha' | 'status' | 'conclusion' | 'createdAt' | 'updatedAt'>;
const githubCancelWindowMs = 5 * 60_000;

/** Match only evidence that existed when the cancellation completed. */
export function matchCompletedCancels<T extends CompletedRun>(
  runs: T[],
  groupOf: (run: T) => string,
  advancesBranch: (run: T) => boolean,
): { run: T; replacement: T }[] {
  const candidates = new Map<string, { run: T; created: number }[]>();
  for (const run of runs) {
    if (!run.headSha || !advancesBranch(run) || run.conclusion === 'skipped') continue;
    const created = Date.parse(run.createdAt);
    if (!Number.isFinite(created)) continue;
    const key = groupOf(run);
    const group = candidates.get(key) ?? [];
    group.push({ run, created });
    candidates.set(key, group);
  }
  for (const group of candidates.values()) group.sort((a, b) => b.run.id - a.run.id);

  return runs.flatMap((run) => {
    if (run.status !== 'completed' || run.conclusion !== 'cancelled' || !run.headSha) return [];
    const cancelled = Date.parse(run.updatedAt);
    if (!Number.isFinite(cancelled)) return [];
    const replacement = candidates
      .get(groupOf(run))
      ?.find(
        (candidate) =>
          candidate.run.id > run.id &&
          candidate.run.headSha !== run.headSha &&
          candidate.created <= cancelled &&
          candidate.created >= cancelled - githubCancelWindowMs,
      )?.run;
    return replacement ? [{ run, replacement }] : [];
  });
}
