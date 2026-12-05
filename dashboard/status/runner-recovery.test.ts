import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OrgRunner, OrgStatus } from './org-status.ts';
import { idleWhileQueued, localRunnerNames } from './placement.ts';
import { problemsOf } from './verdict.ts';
import { now, pc, waiting } from './verdict-fixtures.ts';

const runner = (overrides: Partial<OrgRunner> = {}): OrgRunner => ({
  id: 1,
  name: 'BUILD-PC',
  os: 'Windows',
  status: 'online',
  busy: false,
  labels: ['self-hosted', 'heavy'],
  ...overrides,
});
const diagnose = (runners: OrgRunner[] | null, minutes = 12) => {
  const live = [waiting(minutes)];
  const stuck = idleWhileQueued(runners, localRunnerNames(pc()), live, now);
  const status: OrgStatus = { ok: true, runners, runnersError: null, runs: [], releases: [] };
  return problemsOf(pc(), status, live, stuck, now);
};

test('an online idle matching runner gets diagnosis without an ineffective start action', () => {
  const problems = diagnose([runner()], 2);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].key, 'stuck');
  assert.match(problems[0].detail, /Runners → Details and Running now/);
  assert.match(problems[0].detail, /runner logs/);
  assert.doesNotMatch(problems[0].detail, /restart|reboot|clears/);
  assert.deepEqual(problems[0].fixes, []);
});

for (const [name, runners] of [
  ['busy', [runner({ busy: true })]],
  ['different labels', [runner({ labels: ['self-hosted', 'local'] })]],
  ['remote status unavailable', null],
] as const) {
  test(`${name} leaves an old queue as a wait, without declaring a hung runner`, () => {
    const problems = diagnose(runners === null ? null : [...runners]);
    assert.deepEqual(
      problems.map((problem) => problem.key),
      ['wait-w'],
    );
    assert.deepEqual(problems[0].fixes, [{ kind: 'open', label: 'Open the run', href: waiting(12).url }]);
  });
}

test('a fresh queue does not diagnose an idle matching runner as stuck', () => {
  assert.deepEqual(diagnose([runner()], 0.5), []);
});

test('an offline runner is not described as online and idle', () => {
  const problems = diagnose([runner({ status: 'offline' })]);
  assert.deepEqual(
    problems.map((problem) => problem.key),
    ['offline', 'wait-w'],
  );
  assert.ok(problems.every((problem) => problem.fixes.every((fix) => fix.kind !== 'copy')));
});
