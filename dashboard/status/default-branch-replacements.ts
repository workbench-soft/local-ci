import type { WorkflowRun } from './org-status.ts';

type Run = Pick<WorkflowRun, 'id' | 'event' | 'headSha' | 'conclusion'>;

/** Main checks are the evidence for a merged change, so only their own workflow replaces them. */
export const isDefaultBranch = (branch: string): boolean => branch === 'main' || branch === 'master';

/**
 * On a default branch a run stops only for a newer run of the same workflow with another commit.
 * A path-filtered gate that the newer commit doesn't start keeps running to the end.
 */
export function sameWorkflowReplacements<T extends Run>(
  runs: T[],
  stopped: (run: T) => boolean,
  branchKey: (run: T) => string,
  workflowKey: (run: T) => string,
  advancesBranch: (run: T) => boolean,
): Map<T, T> {
  // A late workflow_run callback can carry an older commit under a newer id, so it takes the
  // order of the newest push or dispatch of its commit instead.
  const commitOrder = new Map<string, number>();
  const commitKey = (run: T) => JSON.stringify([branchKey(run), run.headSha]);
  for (const run of runs) {
    if (!run.headSha || !advancesBranch(run)) continue;
    commitOrder.set(commitKey(run), Math.max(commitOrder.get(commitKey(run)) ?? 0, run.id));
  }
  const orderOf = (run: T) => (run.event === 'workflow_run' ? commitOrder.get(commitKey(run)) : run.id);

  const newest = new Map<string, { run: T; order: number }>();
  for (const run of runs) {
    const order = orderOf(run);
    if (!run.headSha || order === undefined || run.conclusion === 'skipped') continue;
    if (!advancesBranch(run) && run.event !== 'workflow_run') continue;
    const key = workflowKey(run);
    if ((newest.get(key)?.order ?? 0) < order) newest.set(key, { run, order });
  }

  const found = new Map<T, T>();
  for (const run of runs) {
    const order = orderOf(run);
    const replacement = newest.get(workflowKey(run));
    if (!stopped(run) || !run.headSha || order === undefined || !replacement) continue;
    if (replacement.order > order && replacement.run.headSha !== run.headSha) found.set(run, replacement.run);
  }
  return found;
}
