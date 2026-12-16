import type { WorkflowRun } from './org-status.ts';

type Run = Pick<WorkflowRun, 'repo' | 'workflow' | 'branch' | 'event'>;
/** Main LocalCI Checks gather health evidence even during frequent pushes. */
export const protectMainCheck = (run: Run): boolean =>
  run.repo === 'local-ci' && run.workflow === 'Checks' && run.branch === 'main' && run.event === 'push';
