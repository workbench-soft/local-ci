import assert from 'node:assert/strict';
import { test } from 'node:test';
import { board } from './board.ts';
import { liveJobs } from './placement.ts';
import { pc, run, waiting } from './verdict-fixtures.ts';
import { catalogs } from '../i18n/resources.ts';

test('separate a mixed run, an unassigned release and missing job details', () => {
  const r = run(1, 'in_progress', null, 1);
  const job = r.jobs[0];
  r.jobs.push({ ...job, id: 2, runnerName: 'NIFELHEIM-2' }, { ...job, id: 3, runnerName: null });
  const partial = { ...r, id: 4, jobs: [] };
  const jobs = liveJobs([r, partial], new Set(['pc']));
  const { rows } = board([...jobs, waiting(2), { ...waiting(1), workflow: 'Checks' }], [r, partial], pc());
  const group = (section: string) => rows.filter((j) => j.section === section).map((j) => j.runnerName);
  assert.deepEqual(group('here'), ['pc']);
  assert.deepEqual(group('away'), ['NIFELHEIM-2']);
  assert.equal(group('unknown').length, 2);
  assert.equal(group('urgent').length, 1);
  assert.equal(group('waiting').length, 1);
});
test('a busy worker is visible until its job is known', () => {
  const state = pc();
  if (!state.supported) throw Error();
  state.runners[0].worker = true;
  assert.deepEqual(board([], [], state).busy, ['BUILD-PC']);
});
test('all nine board catalogs have matching labels', () => {
  assert.equal(Object.keys(catalogs).length, 9);
  for (const messages of Object.values(catalogs)) {
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(catalogs.en).sort());
    assert.ok(Object.values(messages).every((text) => text.trim()));
  }
});
