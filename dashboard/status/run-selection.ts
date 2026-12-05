import type { ApiRun } from './org-api-types.ts';
import { activeStatuses } from './placement.ts';
import { checkWorkflow, releaseWorkflow } from './workflow-names.ts';

const runsPerRepo = 5;

/**
 * The latest runs of a repo, plus every unfinished run among the runs read.
 * A busy repo queues newer runs on top of the one that builds, so the latest 5 alone hide it.
 */
export function pickRuns<
  T extends Pick<ApiRun, 'status'> &
    Partial<Pick<ApiRun, 'head_sha' | 'workflow_id' | 'head_branch' | 'event' | 'name' | 'conclusion'>>,
>(runs: T[]): T[] {
  const key = (run: T) =>
    run.workflow_id && run.head_branch && run.event
      ? JSON.stringify([run.workflow_id, run.head_branch, run.event])
      : null;
  const active = runs.filter((run) => activeStatuses.has(run.status));
  const activeShas = new Set(active.map((run) => run.head_sha).filter(Boolean));
  const activeKeys = new Set(active.map(key).filter(Boolean));
  const newest = new Map<string, T>();
  const recovery = new Map<string, T>();
  const failures = new Map<number, T>();
  for (const run of runs) {
    if (
      run.head_branch === 'main' &&
      run.workflow_id &&
      run.name &&
      (checkWorkflow(run.name) || releaseWorkflow(run.name)) &&
      !(run.event === 'workflow_run' && run.conclusion === 'skipped')
    ) {
      // Read both the build and its callback: success alone cannot tell whether publication ran.
      const trigger = JSON.stringify([run.workflow_id, run.event]);
      if (!recovery.has(trigger)) recovery.set(trigger, run);
      if (['failure', 'timed_out', 'startup_failure'].includes(run.conclusion ?? '') && !failures.has(run.workflow_id))
        failures.set(run.workflow_id, run);
    }
    const group = key(run);
    if (group && activeKeys.has(group) && !newest.has(group)) newest.set(group, run);
  }
  return runs.filter(
    (run, index) =>
      index < runsPerRepo ||
      (run.workflow_id && recovery.get(JSON.stringify([run.workflow_id, run.event])) === run) ||
      (run.workflow_id && failures.get(run.workflow_id) === run) ||
      activeStatuses.has(run.status) ||
      (run.head_sha && activeShas.has(run.head_sha)) ||
      (key(run) && newest.get(key(run)!) === run),
  );
}
