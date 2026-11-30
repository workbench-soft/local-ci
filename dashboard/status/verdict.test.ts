import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OrgStatus, WorkflowRun } from './org-status.ts';
import type { LiveJob } from './placement.ts';
import type { PcRunner, ThisPcStatus } from './this-pc.ts';
import { failedNewest, problemsOf, restartCommand, verdictOf } from './verdict.ts';

const now = Date.parse('2026-11-30T12:00:00Z');
const minutesBefore = (m: number) => new Date(now - m * 60_000).toISOString();

const run = (id: number, status: string, conclusion: string | null, minutes: number, branch = 'main'): WorkflowRun => ({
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
const pcRunner = (listener: boolean): PcRunner => ({
  folder: 'acme',
  name: 'BUILD-PC',
  taskName: 'GitHub Actions runner (acme)',
  task: listener ? 'Running' : 'Ready',
  listener,
  worker: false,
  lastJobAt: null,
});
const pc = (listener = true): ThisPcStatus => ({ supported: true, runners: [pcRunner(listener)] });
const org = (runs: WorkflowRun[]): OrgStatus => ({ ok: true, runners: null, runnersError: null, runs, releases: [] });
const none = { idle: [], waiting: [] };
const waiting = (minutes: number): LiveJob => ({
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

test('failedNewest keeps a failure only while it is the newest run of its workflow and branch', () => {
  assert.deepEqual(
    failedNewest([run(1, 'completed', 'failure', 10)]).map((r) => r.id),
    [1],
  );
  assert.deepEqual(failedNewest([run(1, 'completed', 'failure', 10), run(2, 'completed', 'success', 5)]), []);
  assert.deepEqual(failedNewest([run(1, 'completed', 'failure', 10), run(2, 'in_progress', null, 5)]), []);
  assert.deepEqual(
    failedNewest([run(1, 'completed', 'failure', 10), run(2, 'completed', 'success', 5, 'fix')]).map((r) => r.id),
    [1],
  );
});

test('a failed newest run asks for a hand and links to the log line of its step', () => {
  const problems = problemsOf(pc(), org([run(1, 'completed', 'failure', 10)]), [], none, now);
  assert.equal(problems[0].title, 'app · Checks failed at Unit tests');
  assert.deepEqual(problems[0].fixes[1], {
    kind: 'open',
    label: 'Open the log line',
    href: 'https://github.com/job/1#step:7:1',
  });
  assert.deepEqual(verdictOf(problems, []), { tone: 'warn', title: 'CI needs a hand' });
});

test('a stopped runner reads as down, with its restart command', () => {
  const problems = problemsOf(pc(false), org([]), [], none, now);
  assert.equal(problems[0].title, 'BUILD-PC is stopped');
  assert.deepEqual(problems[0].fixes, [
    { kind: 'copy', label: 'Copy the restart command', text: restartCommand(['acme']) },
  ]);
  assert.equal(verdictOf(problems, []).title, 'CI is down');
});

test('a job waiting over 10 minutes asks for a hand, a short wait does not', () => {
  assert.equal(problemsOf(pc(), org([]), [waiting(3)], none, now).length, 0);
  assert.equal(problemsOf(pc(), org([]), [waiting(12)], none, now)[0].title, 'app · Release waits 12 min for a runner');
});

test('the verdict says fine when idle and building while jobs run', () => {
  assert.deepEqual(verdictOf([], []), { tone: 'ok', title: 'CI is fine' });
  assert.deepEqual(verdictOf([], [waiting(1)]), { tone: 'busy', title: 'CI is building' });
});

test('GitHub out of reach reads as down', () => {
  const problems = problemsOf(pc(), { ok: false, error: 'fetch failed' }, [], none, now);
  assert.equal(verdictOf(problems, []).title, 'CI is down');
});
