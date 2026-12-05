import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orgName } from './settings.ts';
import { problemsOf, startRunnerCommand, verdictOf } from './verdict.ts';
import { now, pc, pcRunner, org, none } from './verdict-fixtures.ts';

test('a stopped runner offers an accurately named start command', () => {
  const problems = problemsOf(pc(false), org([]), [], none, now);
  assert.equal(problems[0].title, 'BUILD-PC is stopped');
  assert.deepEqual(problems[0].fixes, [
    { kind: 'copy', label: 'Copy the start command', text: startRunnerCommand([orgName]) },
  ]);
  assert.equal(verdictOf(problems, []).title, 'CI is down');
});

test('the command starts the selected tasks without stopping a task or process', () => {
  const command = startRunnerCommand([orgName, `${orgName}-2`]);
  assert.ok(command.includes(`Start-ScheduledTask -TaskName ''GitHub Actions runner (${orgName})''`));
  assert.ok(command.includes(`Start-ScheduledTask -TaskName ''GitHub Actions runner (${orgName} 2)''`));
  assert.doesNotMatch(command, /Stop-|Restart-/);
});

for (const task of ['Running', 'Queued', 'Disabled', null]) {
  test(`a missing listener with task ${task ?? 'missing'} offers diagnosis only`, () => {
    const observed = { ...pcRunner(false), task };
    const problems = problemsOf({ supported: true, runners: [observed] }, org([]), [], none, now);
    assert.equal(problems[0].title, 'BUILD-PC has no detected listener');
    assert.match(problems[0].detail, /Check Runners → Details and inspect the runner logs/);
    assert.deepEqual(problems[0].fixes, []);
  });
}

test('a detected worker prevents a start action even when the task reads Ready', () => {
  const observed = { ...pcRunner(false), worker: true };
  const problems = problemsOf({ supported: true, runners: [observed] }, org([]), [], none, now);
  assert.deepEqual(problems[0].fixes, []);
});
