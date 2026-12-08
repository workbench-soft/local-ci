import assert from 'node:assert/strict';
import test from 'node:test';
import { budgetLine, kindOf, noteAnswer, pageOverBudget, quotaLow } from './github-budget.ts';

const answer = (status: number, remaining: number, reset = 2_000_000_000) => ({
  status,
  headers: new Headers({
    'x-ratelimit-limit': '5000',
    'x-ratelimit-remaining': String(remaining),
    'x-ratelimit-reset': String(reset),
  }),
});

test('a kind groups the calls of every repo and id', () => {
  assert.equal(
    kindOf('/repos/workbench-soft/memories/actions/runs/123/jobs?per_page=100'),
    '/repos/R/actions/runs/N/jobs',
  );
  assert.equal(kindOf('/orgs/workbench-soft/repos?per_page=100&page=2'), '/orgs/workbench-soft/repos');
});

test('a 304 costs nothing, and the line counts the paid calls most first', () => {
  budgetLine();
  noteAnswer('/repos/o/a/actions/runs?per_page=30', answer(200, 4000));
  noteAnswer('/repos/o/b/actions/runs?per_page=30', answer(200, 3999));
  noteAnswer('/repos/o/a/actions/runs/1/jobs', answer(200, 3998));
  noteAnswer('/repos/o/a/actions/runs/2/jobs', answer(304, 3998));
  // A refusal once the quota is spent costs nothing either. A 403 with quota left is a paid call.
  noteAnswer('/repos/o/a/actions/runs/3/jobs', answer(403, 0));
  noteAnswer('/repos/o/a/actions/runs/4/jobs', answer(429, 0));
  const line = budgetLine();
  assert.match(line, /: 3, 0 of 5000 left\. 2 \/repos\/R\/actions\/runs, 1 \/repos\/R\/actions\/runs\/N\/jobs$/);
  assert.match(budgetLine(), /: 0, /);
});

test('the quota is low below half until its reset', () => {
  noteAnswer('/x', answer(200, 2600, 1000));
  assert.equal(quotaLow(999_000), false);
  noteAnswer('/x', answer(200, 2400, 1000));
  assert.equal(quotaLow(999_000), true);
  assert.equal(quotaLow(1_000_000), false);
  assert.equal(quotaLow(999_000, 0.3), false);
});

test('the page keeps to half the hour, spread over it, and stops below half the quota', () => {
  const resetS = 10_000;
  const start = resetS * 1000 - 60 * 60_000;
  noteAnswer('/x', answer(304, 4900, resetS));
  assert.equal(pageOverBudget(start), false);
  // 300 paid at the start of the hour is the burst the first load needs.
  for (let i = 0; i < 300; i++) noteAnswer('/x', answer(200, 4800, resetS));
  assert.equal(pageOverBudget(start), true);
  // A quarter of the way in, half the hour's share has come: 300 + 625.
  assert.equal(pageOverBudget(start + 15 * 60_000), false);
  for (let i = 0; i < 625; i++) noteAnswer('/x', answer(200, 4000, resetS));
  assert.equal(pageOverBudget(start + 15 * 60_000), true);
  assert.equal(pageOverBudget(resetS * 1000), false);
  // Agents spent the rest: below half the quota the page waits whatever it paid.
  noteAnswer('/x', answer(304, 2000, resetS + 3600));
  assert.equal(pageOverBudget(start + 60 * 60_000 + 30 * 60_000), true);
  noteAnswer('/x', answer(304, 3000, resetS + 3600));
  assert.equal(pageOverBudget(start + 60 * 60_000 + 30 * 60_000), false);
});
