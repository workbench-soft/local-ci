import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toRunJob } from './job-data.ts';
import type { ApiJob } from './org-api-types.ts';
import { fixture } from './org-status-fixture.ts';
import type { WorkflowRun } from './org-types.ts';
import { typicalDuration } from './progress.ts';
import { addTypicalTimes } from './run-times.ts';

const repo = 'workbench-soft/good';
const workflowId = 17;
const buildStart = '2025-10-29T12:01:00Z';
const publishStart = '2025-10-29T12:02:00Z';
const history: ApiJob[] = [
  {
    id: 1,
    name: 'build',
    status: 'completed',
    conclusion: 'success',
    runner_name: null,
    labels: [],
    started_at: buildStart,
    completed_at: '2025-10-29T12:01:47Z',
    html_url: 'https://example.test/job/1',
  },
  {
    id: 2,
    name: 'publish',
    status: 'completed',
    conclusion: 'success',
    runner_name: null,
    labels: [],
    started_at: publishStart,
    completed_at: '2025-10-29T12:01:59Z',
    html_url: 'https://example.test/job/2',
  },
];

function activeRun(id: number): WorkflowRun {
  return {
    id,
    repo: 'good',
    workflow: 'ci',
    workflowId,
    title: 'Build',
    branch: 'main',
    event: 'push',
    status: 'in_progress',
    conclusion: null,
    createdAt: '2025-10-29T13:00:00Z',
    startedAt: '2025-10-29T13:00:00Z',
    updatedAt: '2025-10-29T13:01:00Z',
    url: `https://example.test/run/${id}`,
    branchUrl: 'https://example.test/main',
    pullRequests: [],
    jobs: history.map((job) => toRunJob({ ...job, status: 'in_progress', conclusion: null, completed_at: null })),
  };
}

test('two active runs reuse both calculated and unavailable durations', async (context) => {
  fixture.route = (path) => {
    if (path === `/repos/${repo}/actions/workflows/${workflowId}/runs?status=completed&per_page=10`) {
      return {
        status: 200,
        body: {
          workflow_runs: [
            {
              id: 81,
              conclusion: 'success',
              created_at: '2025-10-29T12:00:00Z',
              updated_at: '2025-10-29T12:03:00Z',
            },
          ],
        },
      };
    }
    if (path === `/repos/${repo}/actions/runs/81/jobs?per_page=100`) {
      return { status: 200, body: { jobs: history } };
    }
    return { status: 404 };
  };

  const parse = Date.parse;
  const dates = context.mock.method(Date, 'parse', (value: string) => parse(value));
  const countBuildSamples = () => dates.mock.calls.filter((call) => call.arguments[0] === buildStart).length;
  const countPublishSamples = () => dates.mock.calls.filter((call) => call.arguments[0] === publishStart).length;

  const runs = [activeRun(91), activeRun(92)];
  const past = history.map(toRunJob);
  const baseline = runs.map((run) => run.jobs.map((job) => typicalDuration(job.name, past)));
  const expected = [47_000, null];
  assert.deepEqual(baseline, [expected, expected]);
  assert.deepEqual([countBuildSamples(), countPublishSamples()], [2, 2]);
  dates.mock.resetCalls();

  await addTypicalTimes(repo, runs);
  const actual = runs.map((run) => run.jobs.map((job) => job.typicalMs));
  assert.deepEqual(actual, baseline);
  assert.deepEqual([countBuildSamples(), countPublishSamples()], [1, 1]);
});
