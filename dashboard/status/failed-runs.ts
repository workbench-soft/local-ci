import { toneOfRun } from './headline.ts';
import type { WorkflowRun } from './org-types.ts';
import { releaseEvidence } from './release-evidence.ts';

/** The newest finished run of each repo, workflow and branch that failed, with no newer run on its way. */
export function failedNewest(runs: WorkflowRun[]): WorkflowRun[] {
  const groups = new Map<string, WorkflowRun>();
  for (const run of releaseEvidence(runs)) {
    const key = JSON.stringify([run.repo, run.workflowId || run.workflow, run.branch]);
    const old = groups.get(key);
    if (!old || run.createdAt > old.createdAt || (run.createdAt === old.createdAt && run.id > old.id))
      groups.set(key, run);
  }
  return [...groups.values()].filter((run) => run.status === 'completed' && toneOfRun(run) === 'bad');
}
