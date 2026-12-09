import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixture, freshModule } from './org-status-fixture.ts';

test('two copies of the module, as Next bundles for the page and the sweep, share one cache', async () => {
  const page = await freshModule();
  const sweep = await freshModule();
  await Promise.all([page.fetchOrgStatus(), sweep.fetchOrgStatus()]);
  assert.equal(fixture.calls.filter((path) => path.includes('/orgs/workbench-soft/repos')).length, 1);
  sweep.forgetOrgStatus();
  await page.fetchOrgStatus();
  assert.equal(fixture.calls.filter((path) => path.includes('/orgs/workbench-soft/repos')).length, 2);
});

test('an expired status answers at once while a new load runs, then the new one answers', async () => {
  const { fetchOrgStatus } = await freshModule();
  const first = fetchOrgStatus({ viewer: true });
  await first;
  const store = (globalThis as Record<symbol, { cached: { at: number } }>)[Symbol.for('local-ci.org-status')];
  store.cached.at -= 30_000;
  const repoCalls = () => fixture.calls.filter((path) => path.includes('/orgs/workbench-soft/repos')).length;
  assert.equal(fetchOrgStatus({ viewer: true }), first);
  assert.equal(fetchOrgStatus({ viewer: true }), first);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(repoCalls(), 2);
  assert.notEqual(fetchOrgStatus({ viewer: true }), first);
  assert.equal(repoCalls(), 2);
});

test('a background refresh that ends after a newer full load leaves the newer status in place', async () => {
  const { fetchOrgStatus } = await freshModule();
  await fetchOrgStatus({ viewer: true });
  const store = (globalThis as Record<symbol, { cached: { at: number; status: unknown }; refreshing: unknown }>)[
    Symbol.for('local-ci.org-status')
  ];
  store.cached.at -= 30_000;
  fetchOrgStatus({ viewer: true });
  assert.ok(store.refreshing);
  store.cached.at -= 200_000;
  const full = fetchOrgStatus({ viewer: true });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(store.cached.status, full);
});

test('with no tab watching, the sweep reloads after a minute rather than 20 s', async () => {
  const { fetchOrgStatus } = await freshModule();
  const first = fetchOrgStatus();
  await first;
  const store = (globalThis as Record<symbol, { cached: { at: number } }>)[Symbol.for('local-ci.org-status')];
  store.cached.at -= 30_000;
  const repoCalls = () => fixture.calls.filter((path) => path.includes('/orgs/workbench-soft/repos')).length;
  const before = repoCalls();
  assert.equal(fetchOrgStatus(), first);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(repoCalls(), before);
  fetchOrgStatus({ viewer: true });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(repoCalls(), before + 1);
});

test('with no viewer, the urgent sweep keeps a status for a minute, then reloads rather than serve it stale', async () => {
  const { fetchOrgStatus } = await freshModule();
  const old = await fetchOrgStatus();
  const store = (globalThis as Record<symbol, { cached: { at: number } }>)[Symbol.for('local-ci.org-status')];
  store.cached.at -= 25_000;
  assert.equal(await fetchOrgStatus({ urgent: true }), old);
  store.cached.at -= 40_000;
  assert.notEqual(await fetchOrgStatus({ urgent: true }), old);
  assert.equal(fixture.calls.filter((path) => path.includes('/orgs/workbench-soft/repos')).length, 2);
});

test('tabs that load at the same moment share one set of GitHub calls', async () => {
  const { fetchOrgStatus } = await freshModule();
  await Promise.all([fetchOrgStatus(), fetchOrgStatus(), fetchOrgStatus()]);
  assert.equal(fixture.calls.filter((path) => path.includes('/orgs/workbench-soft/repos')).length, 1);
});
