import type { WorkflowRun } from './org-types.ts';

export const now = Date.parse('2026-12-05T00:00:00Z');
export const sha = 'a'.repeat(40);

export function releaseRun(id: number, changes: Partial<WorkflowRun> = {}): WorkflowRun {
  return {
    id,
    repo: 'sample',
    workflow: 'Release',
    workflowId: 10,
    title: 'Release',
    branch: 'main',
    headSha: sha,
    event: 'push',
    status: 'completed',
    conclusion: 'failure',
    createdAt: new Date(now - 60_000 + id * 1000).toISOString(),
    startedAt: null,
    updatedAt: new Date(now).toISOString(),
    url: `https://github.com/run/${id}`,
    branchUrl: 'https://github.com/branch/main',
    pullRequests: [],
    jobs: [],
    ...changes,
  };
}

export function publisher(id: number, changes: Partial<WorkflowRun> = {}): WorkflowRun {
  return releaseRun(id, { event: 'workflow_run', conclusion: 'success', ...changes });
}
