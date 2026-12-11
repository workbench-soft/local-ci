import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Artifact, activeRunIds, artifactKey, reposToPrune, staleArtifacts } from './artifact-prune.ts';

const sha = 'f84103fa1bf309df28a40f6064bb61e7af3ad771';

function artifact(id: number, name: string, created: string, run = id * 10, expired = false): Artifact {
  return { id, name, size_in_bytes: 1, expired, created_at: `2026-12-${created}T00:00:00Z`, workflow_run: { id: run } };
}

const ids = (list: Artifact[]) => list.map((item) => item.id).sort((a, b) => a - b);

test('only the newest artifact of each name stays', () => {
  const list = [artifact(1, 'report', '01'), artifact(2, 'report', '03'), artifact(3, 'report', '02')];
  assert.deepEqual(ids(staleArtifacts(list, new Set())), [1, 3]);
});

test('artifacts of different names each keep their newest', () => {
  const list = [artifact(1, 'w04', '01'), artifact(2, 'w07', '01'), artifact(3, 'w04', '02')];
  assert.deepEqual(ids(staleArtifacts(list, new Set())), [1]);
});

test('a commit id in the name counts as the same name', () => {
  assert.equal(artifactKey(`kinetic-benchmark-${sha}`), 'kinetic-benchmark-*');
  const list = [artifact(1, `bench-${sha}`, '01'), artifact(2, `bench-${'a'.repeat(40)}`, '02')];
  assert.deepEqual(ids(staleArtifacts(list, new Set())), [1]);
});

test('an artifact of a run still going stays, since a later job may download it', () => {
  const list = [artifact(1, 'site', '01', 77), artifact(2, 'site', '02')];
  assert.deepEqual(ids(staleArtifacts(list, new Set([77]))), []);
});

test('expired artifacts are left alone and never count as the newest', () => {
  const list = [artifact(1, 'site', '01'), artifact(2, 'site', '03', 20, true)];
  assert.deepEqual(ids(staleArtifacts(list, new Set())), []);
});

test('a repo gets a pass once for each newly finished run', () => {
  const runs = [
    { id: 1, repo: 'a', status: 'completed' },
    { id: 2, repo: 'b', status: 'in_progress' },
    { id: 3, repo: 'c', status: 'completed' },
  ];
  const first = reposToPrune(runs, new Set());
  assert.deepEqual([...first.repos].sort(), ['a', 'c']);
  const again = reposToPrune([...runs, { id: 4, repo: 'c', status: 'completed' }], first.finished);
  assert.deepEqual([...again.repos], ['c']);
  assert.deepEqual([...activeRunIds(runs)], [2]);
});
