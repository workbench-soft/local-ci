import assert from 'node:assert/strict';
import test from 'node:test';
import { conditionalFixtureResponse } from '../a11y/conditional-response.ts';

test('the browser fixture serves a stable ETag and an empty 304 for an unchanged GET', async () => {
  const first = await conditionalFixtureResponse(Response.json({ runs: [1] }), new Headers());
  const etag = first.headers.get('etag');
  assert.ok(etag);
  assert.deepEqual(await first.json(), { runs: [1] });
  const headers = new Headers({ 'if-none-match': etag });
  const unchanged = await conditionalFixtureResponse(Response.json({ runs: [1] }), headers);
  assert.equal(unchanged.status, 304);
  assert.equal(await unchanged.text(), '');
  assert.equal(unchanged.headers.get('etag'), etag);
  const changed = await conditionalFixtureResponse(Response.json({ runs: [2] }), headers);
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.get('etag'), etag);
  assert.deepEqual(await changed.json(), { runs: [2] });
});

test('the browser fixture preserves error responses', async () => {
  const response = Response.json({ message: 'Unavailable' }, { status: 503 });
  assert.equal(await conditionalFixtureResponse(response, new Headers()), response);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { message: 'Unavailable' });
});
