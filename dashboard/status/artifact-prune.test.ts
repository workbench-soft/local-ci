import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Artifact, artifactKey, reposToPrune, runStates, staleArtifacts } from './artifact-prune.ts';

const sha = 'f84103fa1bf309df28a40f6064bb61e7af3ad771';
const now = Date.parse('2026-12-03T12:00:00Z');
const none = { active: new Set<number>(), passed: new Set<number>() };

function artifact(id: number, name: string, at: string, run = id * 10, expired = false): Artifact {
  return { id, name, size_in_bytes: 1, expired, created_at: `2026-12-${at}Z`, workflow_run: { id: run } };
}

const ids = (list: Artifact[]) => list.map((item) => item.id).sort((a, b) => a - b);

test('only the newest artifact of each name stays', () => {
  const list = [
    artifact(1, 'report', '03T01:00:00'),
    artifact(2, 'report', '03T03:00:00'),
    artifact(3, 'report', '03T02:00:00'),
  ];
  assert.deepEqual(ids(staleArtifacts(list, none, now)), [1, 3]);
});

test('artifacts of different names each keep their newest', () => {
  const list = [
    artifact(1, 'w04', '03T01:00:00'),
    artifact(2, 'w07', '03T01:00:00'),
    artifact(3, 'w04', '03T02:00:00'),
  ];
  assert.deepEqual(ids(staleArtifacts(list, none, now)), [1]);
});

test('a commit id in the name counts as the same name', () => {
  assert.equal(artifactKey(`kinetic-benchmark-${sha}`), 'kinetic-benchmark-*');
  const list = [artifact(1, `bench-${sha}`, '03T01:00:00'), artifact(2, `bench-${'a'.repeat(40)}`, '03T02:00:00')];
  assert.deepEqual(ids(staleArtifacts(list, none, now)), [1]);
});

test('failure evidence stays a day at most', () => {
  const list = [artifact(1, 'old', '02T11:00:00'), artifact(2, 'fresh', '02T13:00:00')];
  assert.deepEqual(ids(staleArtifacts(list, none, now)), [1]);
});

test('a run that passed leaves no artifact, even its newest', () => {
  const list = [artifact(1, 'screens', '03T11:00:00', 70)];
  assert.deepEqual(ids(staleArtifacts(list, { active: new Set(), passed: new Set([70]) }, now)), [1]);
});

test('an artifact of a run still going stays, since a later job may download it', () => {
  const list = [artifact(1, 'site', '01T00:00:00', 77), artifact(2, 'site', '03T02:00:00')];
  assert.deepEqual(ids(staleArtifacts(list, { active: new Set([77]), passed: new Set() }, now)), []);
});

test('expired artifacts are left alone and never count as the newest', () => {
  const list = [artifact(1, 'site', '03T01:00:00'), artifact(2, 'site', '03T03:00:00', 20, true)];
  assert.deepEqual(ids(staleArtifacts(list, none, now)), []);
});

test('a repo gets a pass once for each newly finished run', () => {
  const runs = [
    { id: 1, repo: 'a', status: 'completed', conclusion: 'success' },
    { id: 2, repo: 'b', status: 'in_progress', conclusion: null },
    { id: 3, repo: 'c', status: 'completed', conclusion: 'failure' },
  ];
  const first = reposToPrune(runs, new Set());
  assert.deepEqual([...first.repos].sort(), ['a', 'c']);
  const again = reposToPrune([...runs, { id: 4, repo: 'c', status: 'completed' }], first.finished);
  assert.deepEqual([...again.repos], ['c']);
  const states = runStates(runs);
  assert.deepEqual([...states.active], [2]);
  assert.deepEqual([...states.passed], [1]);
});
