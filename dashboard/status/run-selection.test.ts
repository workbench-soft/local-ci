import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickRuns } from './org-status.ts';

test('busy repositories retain both the failed build and the callback for step-level verification', () => {
  const unrelated = Array.from({ length: 6 }, (_, id) => ({
    id,
    status: 'completed',
    workflow_id: 99,
    head_branch: 'feature',
    event: 'push',
  }));
  const build = {
    id: 10,
    name: 'Release',
    status: 'completed',
    workflow_id: 1,
    head_branch: 'main',
    event: 'push',
    conclusion: 'failure',
  };
  const wrapper = { ...build, id: 11, event: 'workflow_run', conclusion: 'success' };
  const runs = pickRuns([...unrelated, wrapper, build]);
  assert.ok(runs.includes(build));
  assert.ok(runs.includes(wrapper));
});

test('a failed earlier callback also survives a later callback for a different revision', () => {
  const unrelated = Array.from({ length: 6 }, () => ({ status: 'completed' }));
  const failure = {
    name: 'Deploy web',
    status: 'completed',
    workflow_id: 1,
    head_branch: 'main',
    event: 'workflow_run',
    conclusion: 'failure',
    head_sha: 'new-head',
  };
  const wrapper = { ...failure, conclusion: 'success', head_sha: 'old-head' };
  assert.ok(pickRuns([...unrelated, wrapper, failure]).includes(failure));
});
