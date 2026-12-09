import { beforeEach } from 'node:test';
import { resetGitHubTestState } from './github-test-state.ts';

process.env.GITHUB_TOKEN = 'test-token';

type Route = (path: string) => { status: number; body?: unknown };
export const fixture: { route: Route; calls: string[] } = { route: (path) => healthyOrg(path), calls: [] };

globalThis.fetch = (async (url: string) => {
  const path = url.replace('https://api.github.com', '');
  fixture.calls.push(path);
  const { status, body } = fixture.route(path);
  return new Response(JSON.stringify(body ?? {}), { status });
}) as typeof fetch;

export const apiRun = (id: number) => ({
  id,
  name: 'ci',
  display_title: 'title',
  head_branch: 'main',
  head_sha: `sha-${id}`,
  event: 'push',
  status: 'completed',
  conclusion: 'success',
  created_at: '2025-10-29T12:00:00Z',
  updated_at: '2025-10-29T12:00:00Z',
  html_url: `https://github.com/run/${id}`,
  pull_requests: [{ number: 4 }],
});

const repos = [
  { full_name: 'workbench-soft/good', archived: false },
  { full_name: 'workbench-soft/broken', archived: false },
  { full_name: 'workbench-soft/old', archived: true },
];

export const healthyOrg: Route = (path) => {
  if (path.includes('/actions/runners')) return { status: 200, body: { runners: [] } };
  if (path.includes('/orgs/workbench-soft/repos')) return { status: 200, body: repos };
  if (path.includes('/workbench-soft.github.io/releases?')) return { status: 200, body: [] };
  return { status: 200, body: { workflow_runs: [apiRun(1)] } };
};

// Each test drops the shared store and loads its own copy of the module, so the 20 s cache starts empty.
let copy = 0;
export const freshModule = () => import(`./org-status.ts?copy=${++copy}`) as Promise<typeof import('./org-status.ts')>;

beforeEach(() => {
  resetGitHubTestState();
  fixture.calls = [];
  fixture.route = healthyOrg;
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('local-ci.org-status')];
});
