import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { type RunHistory, readHistoryFile, writeHistoryFile } from './run-history-file.ts';

const date = '2026-12-08T00:00:00Z';
const run = {
  id: 1,
  attempt: 1,
  repo: 'fixture',
  workflow: 'Checks',
  branch: 'main',
  event: 'push',
  conclusion: 'success',
  createdAt: date,
  startedAt: null,
  endedAt: date,
  url: 'https://example.com/run/1',
};
const history: RunHistory = {
  backfilledAt: date,
  runs: [
    run,
    {
      ...run,
      id: 2,
      jobs: { kinds: ['github'], failedJob: null, failedStep: null, failedUrl: null, waitMs: 0 },
    },
  ],
};
const empty: RunHistory = { backfilledAt: null, runs: [] };

test('saved history round-trips and leaves no temporary file', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'ci-history-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'history.json');
  assert.deepEqual(await readHistoryFile(file), empty);
  await writeHistoryFile(history, file);
  assert.deepEqual(await readHistoryFile(file), history);
  assert.deepEqual(await readdir(root), ['history.json']);
  await writeHistoryFile(empty, file);
  assert.deepEqual(await readHistoryFile(file), empty);
});

test('malformed saved history clears the backfill marker and permits recovery', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'ci-history-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'history.json');
  const invalid = [
    '{',
    'null',
    JSON.stringify({ ...history, backfilledAt: 'invalid' }),
    JSON.stringify({ ...history, runs: {} }),
    JSON.stringify({ ...history, runs: [null] }),
    JSON.stringify({ ...history, runs: [{ ...run, attempt: '1' }] }),
    JSON.stringify({ ...history, runs: [{ ...run, createdAt: 'invalid' }] }),
    JSON.stringify({ ...history, runs: [{ ...run, startedAt: 'invalid' }] }),
    JSON.stringify({ ...history, runs: [{ ...run, endedAt: 'invalid' }] }),
    JSON.stringify({ ...history, runs: [{ ...history.runs[1], jobs: null }] }),
    JSON.stringify({
      ...history,
      runs: [{ ...history.runs[1], jobs: { ...history.runs[1]?.jobs, kinds: ['unknown'] } }],
    }),
    JSON.stringify({ ...history, runs: [{ ...history.runs[1], jobs: { ...history.runs[1]?.jobs, waitMs: -1 } }] }),
    JSON.stringify({ ...history, runs: [{ ...run, jobs: { kinds: null } }] }),
  ];
  for (const input of invalid) {
    await writeFile(file, input);
    assert.deepEqual(await readHistoryFile(file), empty, input);
  }
  await writeHistoryFile(history, file);
  assert.deepEqual(await readHistoryFile(file), history);
});
