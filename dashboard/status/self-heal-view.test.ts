import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  activeHealing,
  coverageOf,
  readHealingSnapshot,
  recoveryOwnsRun,
  rememberHealingEvent,
  type HealingSnapshot,
} from './self-heal-view.ts';

const now = Date.now();
const sha = 'a'.repeat(40);
const snapshot: HealingSnapshot = {
  enabled: true,
  heartbeat: now,
  repairs: [{ repo: 'app', base: sha, created: now, phase: 'verifying', sourceRun: 1 }],
  events: [],
  coverage: [],
  error: null,
};

test('only an active, healthy repair owns its original failed run', () => {
  const run = { id: 1, repo: 'app', branch: 'main', headSha: sha };
  assert.equal(recoveryOwnsRun(snapshot, run, now), true);
  assert.equal(recoveryOwnsRun(snapshot, { ...run, id: 2 }, now), false);
  assert.equal(recoveryOwnsRun(snapshot, { ...run, branch: 'feature' }, now), false);
  assert.equal(recoveryOwnsRun(snapshot, { ...run, headSha: 'b'.repeat(40) }, now), false);
  assert.equal(recoveryOwnsRun({ ...snapshot, enabled: false }, run, now), false);
  assert.equal(recoveryOwnsRun({ ...snapshot, heartbeat: now - 21 * 60_000 }, run, now), false);
  assert.equal(activeHealing({ ...snapshot, repairs: [{ ...snapshot.repairs[0], phase: 'blocked' }] }, now).length, 0);
});

test('ledger read tolerates old schemas but reports invalid state without starting the controller', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'heal-view-'));
  const file = join(dir, 'state.json');
  try {
    assert.equal((await readHealingSnapshot(file)).heartbeat, null);
    await writeFile(file, JSON.stringify({ attempted: {}, repairs: snapshot.repairs }));
    assert.deepEqual((await readHealingSnapshot(file)).repairs, snapshot.repairs);
    await writeFile(file, JSON.stringify(snapshot));
    assert.equal((await readHealingSnapshot(file)).heartbeat, now);
    await writeFile(file, '{broken');
    assert.equal((await readHealingSnapshot(file)).error, 'The recovery ledger could not be read.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('activity keeps one record per run and kind; coverage identifies missing dispatch', () => {
  const event = { repo: 'app', sha, runId: 1, at: now, kind: 'attention' as const, detail: 'failed' };
  assert.deepEqual(rememberHealingEvent([event], { ...event, at: now + 1 }), [{ ...event, at: now + 1 }]);
  assert.deepEqual(
    coverageOf('app', now, [
      { name: 'Checks', dispatch: true },
      { name: 'Lint', dispatch: false },
    ]),
    {
      repo: 'app',
      at: now,
      checks: ['Checks', 'Lint'],
      missingDispatch: ['Lint'],
    },
  );
});
