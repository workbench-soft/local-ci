import assert from 'node:assert/strict';
import test from 'node:test';
import { waitForRun } from './wait-for-run.ts';
import { withDeadline } from './deadline.ts';

test('completion checks never overlap and stop after confirmation', async () => {
  let active = 0;
  let calls = 0;
  const result = await waitForRun(
    async () => {
      assert.equal(active++, 0);
      await Promise.resolve();
      active--;
      return { ok: true, finished: ++calls === 3 };
    },
    new AbortController().signal,
    { timeoutMs: 100, pollMs: 0, now: () => 0, sleep: async () => {} },
  );
  assert.deepEqual(result, { ok: true, finished: true });
  assert.equal(calls, 3);
});

test('server and transport errors leave a recoverable, unconfirmed outcome', async () => {
  const signal = new AbortController().signal;
  assert.deepEqual(await waitForRun(async () => ({ ok: false, error: 'Permission denied' }), signal), {
    ok: false,
    error: 'Permission denied',
  });
  assert.match(
    JSON.stringify(
      await waitForRun(async () => {
        throw new Error('Offline');
      }, signal),
    ),
    /Could not confirm.*Offline/,
  );
});

test('a run that never completes reaches a deadline', async () => {
  let now = 0;
  const result = await waitForRun(async () => ({ ok: true, finished: false }), new AbortController().signal, {
    timeoutMs: 4,
    pollMs: 2,
    now: () => now,
    sleep: async (ms) => {
      now += ms;
    },
  });
  assert.equal(result?.ok, false);
  assert.equal(now, 4);
});

test('cancelled observation makes no requests and unresolved requests time out', async () => {
  const abort = new AbortController();
  abort.abort();
  let calls = 0;
  assert.equal(
    await waitForRun(async () => {
      calls++;
      return { ok: true, finished: true };
    }, abort.signal),
    null,
  );
  assert.equal(calls, 0);
  await assert.rejects(withDeadline(new Promise(() => {}), 1), /timed out/);
});
