import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runHeadSha } from './run-target.ts';
import { failedNewest } from './verdict.ts';
import { publisher, releaseRun } from './release-evidence-fixtures.ts';

const target = 'a'.repeat(40);
const main = 'b'.repeat(40);
const callback = { event: 'workflow_run', name: 'Release', display_title: `Release ${target}`, head_sha: main };

test('callbacks use their explicit build target even after main advances', () => {
  assert.equal(runHeadSha(callback), target);
  assert.equal(runHeadSha({ ...callback, name: `Deploy web ${target}`, display_title: 'Deploy web' }), target);
  assert.equal(runHeadSha({ ...callback, display_title: `Release ${target.toUpperCase()}` }), target);
});

test('legacy or unrelated titles cannot claim the newer main head as their publication target', () => {
  for (const display_title of ['Release', `chore: release ${target}`, `Release ${target.slice(0, 7)}`])
    assert.equal(runHeadSha({ ...callback, display_title }), undefined);
  assert.equal(runHeadSha({ ...callback, event: 'push' }), main);
  assert.equal(runHeadSha({ ...callback, name: 'Checks' }), main);
});

test('an unproven callback cannot hide a newer failed build even when its raw main head matches', () => {
  const headSha = runHeadSha({ ...callback, display_title: 'Release' });
  const jobs = [{ publicationSucceeded: true }] as ReturnType<typeof publisher>['jobs'];
  const runs = [publisher(3, { headSha, jobs }), releaseRun(2, { headSha: main })];
  assert.deepEqual(
    failedNewest(runs).map((run) => run.id),
    [2],
  );
});

test('the declared old target resolves only that build, never a failed newer main commit', () => {
  const headSha = runHeadSha(callback);
  const jobs = [{ publicationSucceeded: true }] as ReturnType<typeof publisher>['jobs'];
  const published = publisher(3, { headSha, jobs });
  assert.deepEqual(failedNewest([published, releaseRun(1)]), []);
  assert.deepEqual(
    failedNewest([published, releaseRun(2, { headSha: main }), releaseRun(1)]).map((run) => run.id),
    [2],
  );
});
