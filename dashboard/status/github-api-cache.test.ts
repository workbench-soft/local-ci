import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { callGitHub, getJson, githubStatus } from './github-api.ts';
import { budgetLine } from './github-budget.ts';
import { orgStore } from './org-state.ts';

const NativeResponse = Response;
const path = '/repos/example/project/runs';
const json = (value: unknown, etag = 'one') =>
  new NativeResponse(JSON.stringify(value), { headers: { etag } });
const notModified = () => new NativeResponse(null, { status: 304, headers: { 'x-example': 'cached' } });
let oldToken: string | undefined;

beforeEach(() => {
  oldToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test-only';
  orgStore().etagged.clear();
  budgetLine();
});
afterEach(() => {
  mock.restoreAll();
  globalThis.Response = NativeResponse;
  if (oldToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = oldToken;
});

describe('getJson cached reads', () => {
  it('parses fresh and cached JSON without constructing another Response', async () => {
    let calls = 0;
    mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      calls++;
      assert.equal(new Headers(init.headers).get('If-None-Match'), calls === 1 ? null : 'one');
      return calls === 1 ? json({ value: 'a' }) : notModified();
    });
    let rebuilds = 0;
    globalThis.Response = class extends NativeResponse {
      constructor(...args: ConstructorParameters<typeof NativeResponse>) {
        super(...args);
        rebuilds++;
      }
    };
    const first = await getJson<{ value: string }>(path);
    first.value = 'changed by caller';
    assert.deepEqual(await getJson(path), { value: 'a' });
    assert.equal(rebuilds, 0);
    assert.match(budgetLine(), /min: 1(?:,|\.|$)/);
  });
  it('replaces cached content and separates Accept variants', async () => {
    const replies = [json({ value: 1 }), json({ value: 2 }, 'two'), notModified(), json({ value: 3 }, 'three')];
    const headers: Array<string | null> = [];
    mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      headers.push(new Headers(init.headers).get('If-None-Match'));
      return replies.shift()!;
    });
    assert.deepEqual(await getJson(path), { value: 1 });
    assert.deepEqual(await getJson(path), { value: 2 });
    assert.deepEqual(await getJson(path), { value: 2 });
    assert.deepEqual(await getJson(path, 'application/vnd.github.raw+json'), { value: 3 });
    assert.deepEqual(headers, [null, 'one', 'two', null]);
  });
});

describe('callGitHub compatibility', () => {
  it('shares the cache and returns a readable 200 with current headers on 304', async () => {
    const replies = [json({ value: 1 }), notModified()];
    mock.method(globalThis, 'fetch', async () => replies.shift()!);
    await getJson(path);
    const response = await callGitHub(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-example'), 'cached');
    assert.deepEqual(await response.json(), { value: 1 });
  });
  it('keeps uncached responses and write requests unchanged', async () => {
    const response = new NativeResponse(null, { status: 204 });
    mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      assert.equal(init.method, 'POST');
      assert.equal(init.body, '{"value":1}');
      assert.equal(new Headers(init.headers).get('If-None-Match'), null);
      return response;
    });
    assert.equal(await callGitHub(path, 'POST', {}, { value: 1 }), response);
  });
  it('preserves uncached 304, malformed JSON, and HTTP error handling', async () => {
    const replies = [notModified(), new NativeResponse('invalid'), new NativeResponse(null, { status: 403 })];
    mock.method(globalThis, 'fetch', async () => replies.shift()!);
    assert.equal((await callGitHub(path)).status, 304);
    await assert.rejects(getJson(path), SyntaxError);
    await assert.rejects(getJson(path), (error: unknown) => githubStatus(error) === 403);
  });
});
