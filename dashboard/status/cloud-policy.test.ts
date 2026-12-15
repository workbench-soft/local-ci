import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultCloudPolicy, parseCloudPolicy, pausedCloudPolicy, withProvider } from './cloud-policy.ts';
import {
  blacksmithHeavy,
  blacksmithLight,
  blacksmithWindows,
  localHeavy,
  localLight,
  localWindows,
  oracleLight,
  pickRoutes,
} from './cloud-route.ts';

const state = {
  oracleOnline: true,
  blacksmithOn: true,
  blacksmithUsed: 0,
  blacksmithBudget: 2700,
  githubUsed: null,
  githubBudget: 1700,
};
const lanes = (routes: ReturnType<typeof pickRoutes>) => [routes.light, routes.heavy, routes.windows];

test('Blacksmith defaults off and Oracle remains available', () => {
  assert.deepEqual(defaultCloudPolicy, { blacksmith: false, oracle: true });
  assert.deepEqual(lanes(pickRoutes({ ...state, policy: defaultCloudPolicy })), [
    oracleLight,
    localHeavy,
    localWindows,
  ]);
});

test('explicitly enabling Blacksmith restores its lanes; disabling it restores the other routes', () => {
  const enabled = withProvider(defaultCloudPolicy, 'blacksmith', true);
  assert.deepEqual(lanes(pickRoutes({ ...state, policy: enabled })), [
    blacksmithLight,
    blacksmithHeavy,
    blacksmithWindows,
  ]);
  assert.deepEqual(withProvider(enabled, 'blacksmith', false), defaultCloudPolicy);
  assert.deepEqual(lanes(pickRoutes({ ...state, policy: enabled, blacksmithUsed: null })), [
    oracleLight,
    localHeavy,
    localWindows,
  ]);
});

test('Oracle can be paused independently; an unavailable policy leaves both clouds paused', () => {
  assert.deepEqual(withProvider(defaultCloudPolicy, 'oracle', false), pausedCloudPolicy);
  assert.deepEqual(lanes(pickRoutes({ ...state, policy: pausedCloudPolicy })), [localLight, localHeavy, localWindows]);
  assert.deepEqual(withProvider({ blacksmith: true, oracle: true }, 'oracle', false), {
    blacksmith: true,
    oracle: false,
  });
});

test('only explicit boolean settings are accepted', () => {
  for (const invalid of [
    undefined,
    '',
    'null',
    '[]',
    '{}',
    '{"blacksmith":true}',
    '{"blacksmith":"false","oracle":true}',
  ])
    assert.equal(parseCloudPolicy(invalid), null);
  assert.deepEqual(parseCloudPolicy('{"blacksmith":false,"oracle":true}'), defaultCloudPolicy);
  assert.deepEqual(parseCloudPolicy('{"blacksmith":true,"oracle":false}'), { blacksmith: true, oracle: false });
});
