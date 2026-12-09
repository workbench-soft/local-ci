import assert from 'node:assert/strict';
import test from 'node:test';
import { GitHubThrottle, maxInFlight, readPointsPerMinute, totalPointsPerMinute } from './github-throttle.ts';
import { rateLimitUntil } from './github-rate-limit.ts';

test('a 300-read fan-out limits actual starts and concurrent slots, even without quota headers', async () => {
  const gate = new GitHubThrottle();
  let active = 0;
  let peak = 0;
  let sent = 0;
  await Promise.all(
    Array.from({ length: 300 }, () =>
      gate.run(false, async () => {
        if (gate.reserve(false, 0)) return;
        active++;
        sent++;
        peak = Math.max(peak, active);
        await new Promise<void>((resolve) => setImmediate(resolve));
        active--;
      }),
    ),
  );
  assert.equal(sent, readPointsPerMinute);
  assert.equal(peak, maxInFlight);
  assert.equal(gate.inFlight, 0);
  assert.match(gate.trafficLine(), /80 reads, 0 writes\); 220 held, 0 throttled, peak slots 4/);
  for (let i = 0; i < (totalPointsPerMinute - readPointsPerMinute) / 5; i++) {
    assert.equal(gate.reserve(true, 59_999), undefined);
  }
  assert.equal(gate.reserve(true, 59_999), 'minute budget');
  assert.equal(gate.reserve(false, 60_000), undefined);
});

test('a waiting write takes the next slot and rejected work releases its slot', async () => {
  const gate = new GitHubThrottle();
  const release: (() => void)[] = [];
  const held = Array.from({ length: maxInFlight }, () =>
    gate.run(false, () => new Promise<void>((r) => release.push(r))),
  );
  const order: string[] = [];
  const read = gate.run(false, async () => void order.push('read'));
  const write = gate.run(true, async () => {
    order.push('write');
    throw new Error('failed write');
  });
  const rejected = assert.rejects(write, /failed write/);
  release[0]!();
  await rejected;
  await read;
  assert.deepEqual(order, ['write', 'read']);
  for (const done of release.slice(1)) done();
  await Promise.all(held);
  assert.equal(gate.inFlight, 0);
});

test('primary and explicit secondary responses impose a shared cooldown; permissions do not', () => {
  const now = 100_000;
  const answer = (status: number, headers: Record<string, string> = {}) => ({ status, headers: new Headers(headers) });
  assert.equal(rateLimitUntil(answer(403), 'Forbidden', now), 0);
  assert.equal(rateLimitUntil(answer(403), 'secondary rate limit', now), 160_000);
  assert.equal(rateLimitUntil(answer(429), '', now), 160_000);
  assert.equal(rateLimitUntil(answer(429, { 'retry-after': '90' }), '', now), 190_000);
  assert.equal(rateLimitUntil(answer(429, { 'retry-after': new Date(180_000).toUTCString() }), '', now), 180_000);
  const primary = answer(403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '300' });
  const gate = new GitHubThrottle();
  gate.coolDown(rateLimitUntil(primary, '', now));
  gate.coolDown(now + 60_000);
  assert.equal(gate.reserve(false, 299_999), 'rate-limit cooldown');
  assert.equal(gate.reserve(true, 299_999), 'rate-limit cooldown');
  assert.equal(gate.reserve(true, 300_000), undefined);
});

test('a queued request times out without sending or taking a permit', async () => {
  const gate = new GitHubThrottle();
  const release: (() => void)[] = [];
  const held = Array.from({ length: maxInFlight }, () =>
    gate.run(false, () => new Promise<void>((resolve) => release.push(resolve))),
  );
  const result = await gate.run(false, async () => assert.fail('timed-out request sent'), 0);
  assert.equal(result, undefined);
  assert.equal(gate.inFlight, maxInFlight);
  for (const done of release) done();
  await Promise.all(held);
  assert.equal(gate.inFlight, 0);
});
