import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { holdLease, otherLeader, parseLease } from './org-leader.ts';

process.env.GITHUB_TOKEN = 'test-token';

let sent: string[] = [];
let lease: { status: number; value?: string } = { status: 404 };
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const method = init?.method ?? 'GET';
  sent.push(`${method} ${new URL(url).pathname}`);
  if (method !== 'GET') return new Response(null, { status: 204 });
  return new Response(JSON.stringify({ value: lease.value }), { status: lease.status });
}) as unknown as typeof fetch;

const now = 1_000_000_000;
const value = (pc: string, until: number) => JSON.stringify({ pc, until });

beforeEach(() => {
  sent = [];
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('local-ci.org-status')];
});

test('a missing lease gets created and this PC runs the loops', async () => {
  lease = { status: 404 };
  assert.equal(await holdLease('FENRIR', now), true);
  assert.match(sent[1], /^POST \/orgs\/[^/]+\/actions\/variables$/);
  assert.equal(otherLeader('FENRIR'), null);
});

test("another PC's live lease stays and names the PC that runs the loops", async () => {
  lease = { status: 200, value: value('NIFELHEIM', now + 60_000) };
  assert.equal(await holdLease('FENRIR', now), false);
  assert.equal(sent.length, 1);
  assert.equal(otherLeader('FENRIR'), 'NIFELHEIM');
});

test('a lapsed lease gets taken, this PC own lease renewed only near its end', async () => {
  lease = { status: 200, value: value('NIFELHEIM', now - 1) };
  assert.equal(await holdLease('FENRIR', now), true);
  assert.match(sent[1], /^PATCH \/orgs\/[^/]+\/actions\/variables\/LOCALCI_LEADER$/);
  sent = [];
  lease = { status: 200, value: value('FENRIR', now + 4 * 60_000) };
  assert.equal(await holdLease('FENRIR', now), true);
  assert.equal(sent.length, 1);
  lease = { status: 200, value: value('FENRIR', now + 60_000) };
  assert.equal(await holdLease('FENRIR', now), true);
  assert.match(sent[2], /^PATCH /);
});

test('a broken lease value reads as no lease', () => {
  assert.equal(parseLease('not json'), null);
  assert.equal(parseLease('{"pc":1}'), null);
  assert.deepEqual(parseLease(value('FENRIR', 5)), { pc: 'FENRIR', until: 5 });
});
