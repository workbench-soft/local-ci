import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  blacksmithHeavy,
  blacksmithLight,
  blacksmithWindows,
  type CloudState,
  githubLinux,
  githubWindows,
  localHeavy,
  localLight,
  localWindows,
  oracleLight,
  pickRoutes,
  stuckOnBlacksmith,
  variablesToSet,
} from './cloud-route.ts';

const state: CloudState = {
  policy: { blacksmith: true, oracle: true },
  oracleOnline: false,
  blacksmithOn: true,
  blacksmithUsed: 100,
  blacksmithBudget: 2700,
  githubUsed: 500,
  githubBudget: 1800,
};
const lanes = (changed: Partial<CloudState> = {}) => {
  const routes = pickRoutes({ ...state, ...changed });
  return [routes.light, routes.heavy, routes.windows];
};

test('Blacksmith takes every lane while its minutes last, Oracle online or not', () => {
  assert.deepEqual(lanes(), [blacksmithLight, blacksmithHeavy, blacksmithWindows]);
  assert.deepEqual(lanes({ oracleOnline: true }), [blacksmithLight, blacksmithHeavy, blacksmithWindows]);
  assert.match(pickRoutes(state).why, /2600 of 2700 minutes left/);
});

test('Oracle takes only the light lane once Blacksmith runs out', () => {
  assert.deepEqual(lanes({ blacksmithUsed: 2700, oracleOnline: true }), [oracleLight, githubLinux, githubWindows]);
});

test('GitHub runners come next, then this PC', () => {
  assert.deepEqual(lanes({ blacksmithOn: false }), [githubLinux, githubLinux, githubWindows]);
  for (const githubUsed of [1800, null])
    assert.deepEqual(lanes({ blacksmithOn: false, githubUsed }), [localLight, localHeavy, localWindows]);
});

test('only variables with other labels get set', () => {
  const routes = pickRoutes(state);
  const current = {
    CI_RUNNER: JSON.stringify(blacksmithLight),
    CI_HEAVY_RUNNER: '["self-hosted","heavy"]',
    CI_WINDOWS_RUNNER: JSON.stringify(blacksmithWindows),
  };
  assert.deepEqual(variablesToSet(current, routes), [['CI_HEAVY_RUNNER', JSON.stringify(blacksmithHeavy)]]);
  assert.equal(variablesToSet({}, routes).length, 3);
});

test('a job queued on Blacksmith over 5 minutes marks its run stuck', () => {
  const now = Date.parse('2026-11-02T10:00:00Z');
  const run = (id: number, createdAt: string, labels: string[]) => ({
    id,
    createdAt,
    jobs: [{ status: 'queued', labels, startedAt: null }],
  });
  const runs = [
    run(1, '2026-11-02T09:50:00Z', blacksmithHeavy),
    run(2, '2026-11-02T09:58:00Z', blacksmithHeavy),
    run(3, '2026-11-02T09:50:00Z', localHeavy),
  ];
  assert.deepEqual(
    stuckOnBlacksmith(runs, now).map((item) => item.id),
    [1],
  );
});

test('jobs move to the PC labels once finished and running minutes reach the free 2000 less the margin', () => {
  const stop = { blacksmithOn: false, githubBudget: 2000 - 300 };
  assert.deepEqual(lanes({ ...stop, githubUsed: 1699 }), [githubLinux, githubLinux, githubWindows]);
  assert.deepEqual(lanes({ ...stop, githubUsed: 1700 }), [localLight, localHeavy, localWindows]);
  assert.deepEqual(lanes({ ...stop, githubUsed: 1930 }), [localLight, localHeavy, localWindows]);
});
