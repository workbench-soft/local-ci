import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failedNewest, problemsOf, verdictOf } from './verdict.ts';
import { now, run, pc, org, none, waiting } from './verdict-fixtures.ts';

test('failedNewest keeps a failure only while it is the newest run of its workflow and branch', () => {
  assert.deepEqual(
    failedNewest([run(1, 'completed', 'failure', 10)]).map((r) => r.id),
    [1],
  );
  assert.deepEqual(failedNewest([run(1, 'completed', 'failure', 10), run(2, 'completed', 'success', 5)]), []);
  assert.deepEqual(failedNewest([run(1, 'completed', 'failure', 10), run(2, 'in_progress', null, 5)]), []);
  assert.deepEqual(
    failedNewest([run(1, 'completed', 'failure', 10), run(2, 'completed', 'success', 5, 'fix')]).map((r) => r.id),
    [1],
  );
});

test('a failed newest run asks for a hand and links to the log line of its step', () => {
  const problems = problemsOf(pc(), org([run(1, 'completed', 'failure', 10)]), [], none, now);
  assert.equal(problems[0].title, 'app · Checks failed at Unit tests');
  assert.deepEqual(problems[0].fixes[1], {
    kind: 'open',
    label: 'Open the log line',
    href: 'https://github.com/job/1#step:7:1',
  });
  assert.deepEqual(verdictOf(problems, []), { tone: 'warn', title: 'CI needs a hand' });
});

test('a job waiting over 10 minutes asks for a hand, a short wait does not', () => {
  assert.equal(problemsOf(pc(), org([]), [waiting(3)], none, now).length, 0);
  assert.equal(problemsOf(pc(), org([]), [waiting(12)], none, now)[0].title, 'app · Release waits 12 min for a runner');
});

test('the verdict says fine when idle and building while jobs run', () => {
  assert.deepEqual(verdictOf([], []), { tone: 'ok', title: 'CI is fine' });
  assert.deepEqual(verdictOf([], [waiting(1)]), { tone: 'busy', title: 'CI is building' });
});

test('GitHub out of reach reads as down', () => {
  const problems = problemsOf(pc(), { ok: false, error: 'fetch failed' }, [], none, now);
  assert.equal(verdictOf(problems, []).title, 'CI is down');
});
