import type { WorkflowRun } from './org-types.ts';
import { releaseWorkflow } from './workflow-names.ts';
import type { Target } from './priority-watch.ts';

export function validTarget(repo: unknown, id: unknown) {
  return (
    typeof repo === 'string' && /^[a-z0-9][a-z0-9._-]{0,99}$/i.test(repo) && Number.isSafeInteger(id) && Number(id) > 0
  );
}
export function windowsLane(labels: string[]) {
  const names = labels.map((l) => l.toLowerCase());
  return (
    names.includes('self-hosted') &&
    names.some((l) => ['heavy', 'local', 'windows'].includes(l)) &&
    names.every((l) => ['self-hosted', 'windows', 'local', 'heavy', 'x64'].includes(l))
  );
}
export function priorityTarget(run: WorkflowRun): Target | undefined {
  if (!validTarget(run.repo, run.id) || !releaseWorkflow(run.workflow) || run.branch !== 'main') return;
  if (/^(deploy|site)\b/i.test(run.workflow)) return;
  if (!Number.isSafeInteger(run.workflowId) || run.workflowId <= 0 || run.status === 'completed') return;
  if (!['push', 'workflow_dispatch'].includes(run.event) || run.headRepo !== 'workbench-soft/' + run.repo) return;
  if (!run.jobs.some((job) => job.status === 'queued' && windowsLane(job.labels))) return;
  return { repo: run.repo, id: run.id, workflow: String(run.workflowId) };
}
