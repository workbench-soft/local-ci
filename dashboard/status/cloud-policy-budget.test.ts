import assert from 'node:assert/strict';
import test from 'node:test';
import { cloudPolicyResponse } from '../a11y/cloud-policy-service.ts';

test('provider changes require fresh reads and recover after the minute budget resets', async (t) => {
  const previous = { RUNNER_ORG: process.env.RUNNER_ORG, GITHUB_TOKEN: process.env.GITHUB_TOKEN };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.RUNNER_ORG = 'acme-apps';
  process.env.GITHUB_TOKEN = 'fixture-only';
  const { getJson } = await import('./github-api.ts');
  const { readPointsPerMinute } = await import('./github-throttle.ts');
  const { saveCloudProvider, readCloudPolicy } = await import('./cloud-policy-store.ts');
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fixture-only');
    const method = init?.method ?? 'GET';
    calls.push(method);
    const policy = cloudPolicyResponse(url, method, init?.body);
    if (policy) return policy;
    assert.equal(method, 'GET');
    assert.equal(url.pathname, '/fixture');
    return Response.json({});
  });

  assert.deepEqual(await saveCloudProvider('oracle', false), { blacksmith: false, oracle: false });
  assert.deepEqual(calls, ['GET', 'POST', 'GET']);
  // A policy save costs seven points: two fresh GETs and one write.
  for (let i = 7; i < readPointsPerMinute; i++) await getJson('/fixture');
  const before = calls.length;
  assert.equal(before, readPointsPerMinute - 4);
  await assert.rejects(saveCloudProvider('oracle', true), /minute budget/);
  assert.equal(calls.length, before, 'held preflight sends no write or stale read');
  const paused = await readCloudPolicy();
  assert.match(paused.error ?? '', /minute budget/);
  assert.deepEqual(paused.policy, { blacksmith: false, oracle: false });

  now += 60_000;
  assert.deepEqual(await saveCloudProvider('oracle', true), { blacksmith: false, oracle: true });
  assert.deepEqual(calls.slice(before), ['GET', 'PATCH', 'GET']);
  assert.deepEqual(await readCloudPolicy(), {
    policy: { blacksmith: false, oracle: true },
    exists: true,
    error: null,
  });
});
