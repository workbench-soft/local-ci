import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiRun, fixture, freshModule, healthyOrg } from './org-status-fixture.ts';

test('a failed run names its failed job and step, and releases come from the public repo', async () => {
  fixture.route = (path) => {
    if (path.includes('/workbench-soft.github.io/releases')) {
      return {
        status: 200,
        body: [
          {
            tag_name: 'good-v1',
            name: 'Good v1',
            html_url: 'https://r',
            created_at: '2025-10-29T12:00:00Z',
            assets: [],
          },
        ],
      };
    }
    if (path.endsWith('/jobs?per_page=100')) {
      return {
        status: 200,
        body: {
          jobs: [
            {
              id: 7,
              name: 'build',
              status: 'completed',
              conclusion: 'failure',
              runner_name: 'pc',
              labels: [],
              started_at: null,
              html_url: 'https://job/7',
              steps: [
                { name: 'Checkout', conclusion: 'success' },
                { name: 'Test', conclusion: 'failure' },
              ],
            },
          ],
        },
      };
    }
    if (path.includes('/actions/runs?'))
      return { status: 200, body: { workflow_runs: [{ ...apiRun(1), conclusion: 'failure' }] } };
    return healthyOrg(path);
  };
  const { fetchOrgStatus, failureOf } = await freshModule();
  const status = await fetchOrgStatus();
  assert.equal(status.ok, true);
  if (!status.ok) return;
  assert.deepEqual(failureOf(status.runs[0]), { job: 'build', step: 'Test', url: 'https://job/7' });
  assert.deepEqual(
    status.releases.map((release) => release.tag),
    ['good-v1'],
  );
  assert.deepEqual(status.runs[0].pullRequests, [{ number: 4, url: 'https://github.com/workbench-soft/good/pull/4' }]);
  assert.equal(status.runs[0].branchUrl, 'https://github.com/workbench-soft/good/tree/main');
});

test('a run that passed on a rerun shows the jobs of its new attempt', async () => {
  let attempt = 1;
  const job = (conclusion: string) => ({
    id: attempt,
    name: 'checks',
    status: 'completed',
    conclusion,
    runner_name: 'pc',
    labels: [],
    started_at: null,
    completed_at: null,
    html_url: 'https://job',
  });
  fixture.route = (path) => {
    if (path.endsWith('/jobs?per_page=100'))
      return { status: 200, body: { jobs: [job(attempt === 1 ? 'failure' : 'success')] } };
    if (path.includes('/actions/runs?')) {
      const run = { ...apiRun(1), run_attempt: attempt, conclusion: attempt === 1 ? 'failure' : 'success' };
      return { status: 200, body: { workflow_runs: [run] } };
    }
    return healthyOrg(path);
  };
  const { fetchOrgStatus, forgetOrgStatus } = await freshModule();
  const conclusions = async () => {
    const status = await fetchOrgStatus();
    return status.ok && status.runs.flatMap((run) => run.jobs.map((item) => item.conclusion));
  };
  assert.deepEqual(await conclusions(), ['failure', 'failure']);
  // The rerun happens on GitHub, so the page hears of it only through the attempt number.
  attempt = 2;
  forgetOrgStatus();
  assert.deepEqual(await conclusions(), ['success', 'success']);
});
