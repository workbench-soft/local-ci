import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { callGitHub, getJson, githubStatus } from './github-api.ts';
import { budgetStore, pageOverBudget } from './github-budget.ts';
import { githubThrottle } from './github-throttle.ts';
import { orgStore } from './org-state.ts';

const path = '/repos/example/project/runs';
let oldToken: string | undefined;
beforeEach(() => {
  oldToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test-only';
  orgStore().etagged.clear();
  const budget = budgetStore();
  budget.quota = null;
  delete budget.hour;
  delete budget.share;
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('local-ci.github-throttle')];
});
afterEach(() => {
  mock.restoreAll();
  if (oldToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = oldToken;
});

test('conditional reads count towards the HTTP budget and cached reads need no send past it', async () => {
  let calls = 0;
  let conditional = 0;
  let active = 0;
  let peak = 0;
  mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    calls++;
    active++;
    peak = Math.max(peak, active);
    await new Promise<void>((resolve) => setImmediate(resolve));
    active--;
    if (init.method === 'POST') return new Response(null, { status: 204 });
    if (new Headers(init.headers).get('If-None-Match') === 'one') {
      conditional++;
      return new Response(null, { status: 304 });
    }
    return new Response('{"value":1}', { headers: { etag: 'one' } });
  });
  assert.deepEqual(await getJson(path), { value: 1 });
  const results = await Promise.all(Array.from({ length: 100 }, () => getJson(path)));
  assert.ok(results.every((result) => JSON.stringify(result) === '{"value":1}'));
  assert.equal(calls, 80);
  assert.equal(conditional, 79);
  assert.equal(peak, 4);
  assert.equal((await callGitHub(path, 'POST')).status, 204);
  assert.equal(calls, 81);
  assert.match(githubThrottle().trafficLine(), /81 \(80 reads, 1 writes\); 21 held/);
});

test('a secondary 403 stops subsequent reads and writes, using a cached read without retrying', async () => {
  let calls = 0;
  mock.method(globalThis, 'fetch', async () => {
    calls++;
    return calls === 1
      ? new Response('{"value":1}', { headers: { etag: 'one' } })
      : new Response('{"message":"You have exceeded a secondary rate limit."}', { status: 403 });
  });
  await getJson(path);
  await assert.rejects(getJson('/uncached'), (error: unknown) => githubStatus(error) === 403);
  assert.deepEqual(await getJson(path), { value: 1 });
  await assert.rejects(getJson('/another'), (error: unknown) => githubStatus(error) === 429);
  await assert.rejects(callGitHub('/cancel', 'POST'), (error: unknown) => githubStatus(error) === 429);
  assert.equal(calls, 2);
});

test('the hourly budget reserves possible paid requests that are still in flight', () => {
  const now = 100_000;
  const resetMs = now + 60 * 60_000;
  const budget = budgetStore();
  budget.quota = { limit: 5000, remaining: 4000, resetMs };
  budget.hour = { resetMs, paid: 11 };
  assert.equal(pageOverBudget(now), false);
  assert.equal(pageOverBudget(now, 2), true);
});
