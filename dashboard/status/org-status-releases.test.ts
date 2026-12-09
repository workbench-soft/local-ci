import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixture, freshModule, healthyOrg } from './org-status-fixture.ts';

test('a second load sends the ETag back, and a 304 answer reuses the runs read before', async () => {
  const realFetch = globalThis.fetch;
  const sent: (string | undefined)[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.github.com', '');
    const tag = (init.headers as Record<string, string>)['If-None-Match'];
    if (path.includes('/repos/workbench-soft/good/actions/runs?')) sent.push(tag);
    if (tag) return new Response(null, { status: 304 });
    const { status, body } = healthyOrg(path);
    return new Response(JSON.stringify(body), { status, headers: { etag: `"${path}"` } });
  }) as typeof fetch;
  try {
    const { fetchOrgStatus, forgetOrgStatus } = await freshModule();
    const first = await fetchOrgStatus();
    forgetOrgStatus();
    const second = await fetchOrgStatus();
    assert.deepEqual(sent, [undefined, '"/repos/workbench-soft/good/actions/runs?per_page=30"']);
    assert.deepEqual(second, first);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('transient release API errors preserve the last published app inventory and report the failure', async () => {
  let broken = false;
  fixture.route = (path) => {
    if (path.includes('/workbench-soft.github.io/releases?'))
      return broken
        ? { status: 503 }
        : {
            status: 200,
            body: [
              {
                tag_name: 'shuttrix-v2026.11.20.1',
                name: 'Shuttrix',
                html_url: 'https://release',
                created_at: '2026-11-20T00:00:00Z',
                assets: [],
              },
            ],
          };
    return healthyOrg(path);
  };
  const statusApi = await freshModule();
  const first = await statusApi.fetchOrgStatus();
  assert.equal(first.ok && first.releases.length, 1);
  broken = true;
  statusApi.forgetOrgStatus();
  const second = await statusApi.fetchOrgStatus();
  assert.equal(second.ok && second.releases[0]?.tag, 'shuttrix-v2026.11.20.1');
  assert.match(second.ok ? (second.releasesError ?? '') : '', /503/);
});

test('all pages of public releases are read, not only the first hundred', async () => {
  const release = (id: number) => ({
    tag_name: `sample${id}-v2026.11.20.1`,
    name: `Sample ${id}`,
    html_url: `https://release/${id}`,
    created_at: '2026-11-20T00:00:00Z',
    assets: [],
  });
  fixture.route = (path) => {
    if (path.includes('/workbench-soft.github.io/releases?'))
      return {
        status: 200,
        body: path.includes('page=2') ? [release(100)] : Array.from({ length: 100 }, (_, id) => release(id)),
      };
    return healthyOrg(path);
  };
  const result = await (await freshModule()).fetchOrgStatus();
  assert.equal(result.ok && result.releases.length, 101);
  assert.equal(result.ok && result.releasesError, null);
});
