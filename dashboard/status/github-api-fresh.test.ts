import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { getJson, githubStatus } from './github-api.ts';
import { githubThrottle } from './github-throttle.ts';
import { orgStore } from './org-state.ts';
import { resetGitHubTestState } from './github-test-state.ts';

const path = '/repos/example/project/actions/artifacts';
let oldToken: string | undefined;
beforeEach(() => {
  oldToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test-only';
  orgStore().etagged.clear();
  resetGitHubTestState();
});
afterEach(() => {
  mock.restoreAll();
  if (oldToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = oldToken;
});

test('fresh cleanup inventory accepts a real 304 but rejects an unvalidated cached answer', async () => {
  let calls = 0;
  const inventory = { artifacts: [{ id: 1 }] };
  mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    calls++;
    if (calls === 1) return Response.json(inventory, { headers: { etag: 'one' } });
    assert.equal(new Headers(init.headers).get('if-none-match'), 'one');
    return new Response(null, { status: 304 });
  });
  assert.deepEqual(await getJson(path, undefined, true), inventory);
  assert.deepEqual(await getJson(path, undefined, true), inventory);
  githubThrottle().coolDown(Date.now() + 60_000);
  // Ordinary dashboard reads may still show cached data.
  assert.deepEqual(await getJson(path), inventory);
  // A destructive cleanup preview needs server-confirmed data.
  await assert.rejects(getJson(path, undefined, true), (error: unknown) => githubStatus(error) === 429);
  assert.equal(calls, 2);
});
