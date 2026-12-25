import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test, type TestContext } from 'node:test';
import { failedRun, fakeGitHub, repairInRealRepo, sha } from './self-heal-replay.fixture.ts';

const minute = 60_000;
let fake = fakeGitHub();
let repair = repairInRealRepo;
const nothing = () => undefined;
const call = (...args: Parameters<typeof fake.call>) => fake.call(...args);
mock.module('./org-status.ts', {
  namedExports: {
    callGitHub: call,
    fetchOrgStatus: async () => ({ ok: true, runs: [failedRun()] }),
    forgetOrgStatus: nothing,
    forgetRunJobs: nothing,
  },
});
mock.module('./self-heal-format.ts', {
  namedExports: { formatRevision: () => repair(), probeAiRepair: async () => true },
});
const loop = () =>
  (globalThis as Record<symbol, { started: boolean; busy: boolean }>)[Symbol.for('local-ci.self-heal')]!;

/** Starts the controller on an empty ledger. The answer runs its next scan to the end. */
async function controller(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'local-ci-ledger-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  process.env.CI_HEAL_STATE_FILE = join(dir, 'state.json');
  process.env.CI_HEAL_AI = 'off';
  t.mock.method(console, 'log', nothing);
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { startSelfHealing } = await import('./self-heal.ts');
  loop().started = false;
  startSelfHealing();
  return async (wait: number) => {
    t.mock.timers.tick(wait);
    while (loop().busy) await new Promise((done) => setImmediate(done));
  };
}
const count = (write: string) => fake.github.writes.filter((item) => item === write).length;

test('a format failure is repaired once, and a repeat of the event opens no second PR', async (t) => {
  fake = fakeGitHub();
  repair = repairInRealRepo;
  const scan = await controller(t);
  await scan(minute);
  assert.deepEqual(fake.github.blobs, ['export const a = { b: 1 };\n']);
  assert.equal(count('POST /pulls'), 1);
  assert.equal(count('PUT /pulls/9/merge'), 1);
  // The same failed run comes again, first with main on the repair, then with main back on the failed commit.
  await scan(5 * minute);
  fake.github.main = sha('a');
  await scan(5 * minute);
  assert.equal(count('POST /pulls'), 1);
  assert.equal(count('PUT /pulls/9/merge'), 1);
});

test('a repair is dropped when main moves while the formatter runs', async (t) => {
  fake = fakeGitHub();
  repair = async () => {
    fake.github.main = sha('e');
    return [{ path: 'a.ts', content: Buffer.from('new').toString('base64'), mode: '100644' }];
  };
  const scan = await controller(t);
  await scan(minute);
  await scan(5 * minute);
  assert.equal(count('POST /git/refs'), 0);
  assert.equal(count('POST /pulls'), 0);
});

test('a failure of an older main revision gets no repair', async (t) => {
  fake = fakeGitHub();
  fake.github.main = sha('e');
  repair = async () => assert.fail('the formatter ran');
  const scan = await controller(t);
  await scan(minute);
  assert.equal(count('POST /pulls'), 0);
  assert.equal(count('POST /git/refs'), 0);
});
