import type { OrgStatus, WorkflowRun } from './org-status.ts';
import type { LiveJob } from './placement.ts';
import type { PcRunner, ThisPcStatus } from './this-pc.ts';
import { orgName } from './settings.ts';

export const now = Date.parse('2026-11-30T12:00:00Z');
const minutesBefore = (m: number) => new Date(now - m * 60_000).toISOString();

export const run = (
  id: number,
  status: string,
  conclusion: string | null,
  minutes: number,
  branch = 'main',
): WorkflowRun => ({
  id,
  repo: 'app',
  workflow: 'Checks',
  title: 'feat: x',
  workflowId: 1,
  branch,
  event: 'push',
  status,
  conclusion,
  createdAt: minutesBefore(minutes),
  startedAt: minutesBefore(minutes),
  updatedAt: minutesBefore(minutes - 1),
  url: `https://github.com/run/${id}`,
  branchUrl: 'https://github.com/tree/main',
  pullRequests: [],
  jobs: [
    {
      id,
      name: 'checks',
      status,
      conclusion,
      runnerName: 'pc',
      labels: [],
      startedAt: null,
      completedAt: null,
      url: `https://github.com/job/${id}`,
      failedStep: conclusion === 'failure' ? 'Unit tests' : null,
      failedStepNumber: conclusion === 'failure' ? 7 : null,
      steps: { done: 0, total: 0, current: null },
      typicalMs: null,
    },
  ],
});
export const pcRunner = (listener: boolean): PcRunner => ({
  folder: orgName,
  name: 'BUILD-PC',
  taskName: `GitHub Actions runner (${orgName})`,
  task: listener ? 'Running' : 'Ready',
  listener,
  worker: false,
  lastJobAt: null,
});
export const pc = (listener = true): ThisPcStatus => ({ supported: true, runners: [pcRunner(listener)] });
export const org = (runs: WorkflowRun[]): OrgStatus => ({
  ok: true,
  runners: null,
  runnersError: null,
  runs,
  releases: [],
});
export const none = { idle: [], waiting: [] };
export const waiting = (minutes: number): LiveJob => ({
  key: 'w',
  runId: 9,
  repo: 'app',
  workflow: 'Release',
  name: null,
  place: 'waiting',
  runnerName: null,
  labels: ['self-hosted', 'heavy'],
  kind: 'pc',
  since: minutesBefore(minutes),
  url: 'https://github.com/run/9',
  steps: null,
  typicalMs: null,
});
