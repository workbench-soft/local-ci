import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attentionFor, noticeIssue } from './self-heal-notice.ts';
import type { HealingEvent } from './self-heal-view.ts';

const now = Date.now();
const sha = 'a'.repeat(40);
const event: HealingEvent = {
  repo: 'app',
  runId: 123,
  sha,
  at: now,
  kind: 'attention',
  detail: 'Private diagnostic @someone',
};
const run = { repo: 'app', id: 123, headSha: sha };

test('only exhausted recent current failures can become notices', () => {
  assert.deepEqual(attentionFor([event], [], [], [run], now), [event]);
  assert.deepEqual(attentionFor([{ ...event, kind: 'retry' }], [], [], [run], now), []);
  assert.deepEqual(attentionFor([event], [], [], [{ ...run, headSha: 'b'.repeat(40) }], now), []);
  assert.deepEqual(attentionFor([event], [], [], [], now), []);
  assert.deepEqual(attentionFor([event], [], [], [run], now + 49 * 3600_000), []);
  assert.deepEqual(
    attentionFor([{ ...event, detail: 'Automatic recovery failed. See the LocalCI log.' }], [], [], [run], now),
    [],
  );
});

test('notices are suppressed for active repairs or an existing reserved delivery', () => {
  const repair = { repo: 'app', base: sha, phase: 'verifying' as const, created: now };
  assert.deepEqual(attentionFor([event], [], [repair], [run], now), []);
  assert.deepEqual(attentionFor([event], [], [{ ...repair, phase: 'blocked' }], [run], now), [event]);
  assert.deepEqual(
    attentionFor([event], [{ repo: 'app', runId: 123, sha, at: now, status: 'reserved' }], [], [run], now),
    [],
  );
});

test('issue body includes only bounded run identity, never failure diagnostics', () => {
  const issue = noticeIssue('workbench-soft', event, 'owner');
  assert.match(issue.body, /actions\/runs\/123/);
  assert.equal(issue.body.includes(event.detail), false);
  assert.deepEqual(issue.assignees, ['owner']);
  assert.equal(noticeIssue('workbench-soft', event, '@everyone').assignees, undefined);
  assert.throws(() => noticeIssue('workbench-soft', { ...event, repo: '../other' }));
});
