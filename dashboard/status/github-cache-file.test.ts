import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getJson } from './github-api.ts';
import { budgetStore } from './github-budget.ts';
import { loadGitHubCache, saveGitHubCache } from './github-cache-file.ts';

process.env.GITHUB_TOKEN = 'test-token';

const sentEtags: (string | null)[] = [];
globalThis.fetch = (async (_url: string, init?: RequestInit) => {
  const etag = new Headers(init?.headers).get('if-none-match');
  sentEtags.push(etag);
  if (etag === '"e1"') return new Response(null, { status: 304 });
  return new Response(JSON.stringify({ runs: 1 }), { status: 200, headers: { etag: '"e1"' } });
}) as unknown as typeof fetch;

const dropStore = () => delete (globalThis as Record<symbol, unknown>)[Symbol.for('local-ci.org-status')];

test('a restart sends the saved ETag, so an unchanged answer costs nothing', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'gh-cache-')), 'github-cache.json');
  dropStore();
  assert.deepEqual(await getJson('/repos/o/app/actions/runs'), { runs: 1 });
  assert.equal(await saveGitHubCache(file), 1);
  dropStore();
  assert.equal(await loadGitHubCache(file), 1);
  assert.deepEqual(await getJson('/repos/o/app/actions/runs'), { runs: 1 });
  assert.deepEqual(sentEtags, [null, '"e1"']);
});

test('the hour spend comes back until its reset, and a broken file loads nothing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gh-cache-'));
  const now = 1_000_000;
  const file = join(dir, 'hour.json');
  await writeFile(file, JSON.stringify({ hour: { resetMs: now + 60_000, paid: 120 }, answers: [['k', 1, 'b']] }));
  assert.equal(await loadGitHubCache(file, now), 0);
  assert.deepEqual(budgetStore().hour, { resetMs: now + 60_000, paid: 120 });
  const broken = join(dir, 'broken.json');
  await writeFile(broken, '{"answers": [');
  assert.equal(await loadGitHubCache(broken, now), 0);
});
