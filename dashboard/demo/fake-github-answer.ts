import { org, ago, runners } from './fake-github-env.ts';
import { runs, down } from './fake-github-state.ts';
import { apiRun, apiJobs, release } from './fake-github-api-data.ts';
import { notes, logs } from './fake-github-diagnostics.ts';

export function answer(path: string): unknown {
  const url = new URL(path, 'https://api.github.com');
  const parts = url.pathname.split('/').filter(Boolean);
  if (url.pathname === '/search/issues')
    return {
      items: [
        {
          number: 27,
          title: 'Warn about the next camera',
          html_url: 'https://github.com/acme-apps/spotthecam/pull/27',
          updated_at: ago(2),
          repository_url: 'https://api.github.com/repos/acme-apps/spotthecam',
        },
        {
          number: 19,
          title: 'Fix note moves',
          html_url: 'https://github.com/acme-apps/keeppad/pull/19',
          updated_at: ago(12),
          repository_url: 'https://api.github.com/repos/acme-apps/keeppad',
        },
        {
          number: 8,
          title: 'Sort the weekly shop',
          html_url: 'https://github.com/acme-apps/tickalot/pull/8',
          updated_at: ago(15),
          repository_url: 'https://api.github.com/repos/acme-apps/tickalot',
        },
      ],
    };
  if (url.pathname.endsWith('/actions/runners')) {
    return {
      runners: runners.map((name, i) => ({
        id: i + 1,
        name,
        os: 'Windows',
        status: down(i) ? 'offline' : 'online',
        busy: name === 'BUILD-PC' && runs.some((r) => r.status === 'in_progress'),
        labels: [{ name: 'self-hosted' }, { name: i ? 'local' : 'heavy' }],
      })),
    };
  }
  if (url.pathname === `/orgs/${org}/repos`) {
    return [...new Set(runs.map((r) => r.repo))].map((repo) => ({
      name: repo,
      full_name: `${org}/${repo}`,
      archived: false,
    }));
  }
  if (url.pathname.endsWith('/releases')) {
    return [
      release('tickalot', 'Tick-a-Lot', 130),
      release('keeppad', 'KeepPad', 45),
      release('memoire', 'Memoire', 80),
      release('servohop', 'ServoHop', 300),
      release('tripforge', 'TripForge', 200),
      release('pocketbird', 'PocketBird', 360),
    ];
  }
  // The annotations and the log say why a job failed or stopped.
  if (url.pathname.endsWith('/annotations')) return (notes[Number(parts[4])] ?? []).map((message) => ({ message }));
  if (url.pathname.endsWith('/logs')) return logs[Number(parts[5])] ?? '';
  if (url.pathname.endsWith('/jobs')) {
    const found = runs.find((r) => r.id === Number(parts[5]));
    return { jobs: found ? apiJobs(found) : [] };
  }
  // Each repo has a deploy workflow.
  if (parts[4] === 'workflows' && parts.length === 5) {
    return { workflows: [{ id: 900, name: 'Deploy', path: '.github/workflows/deploy.yml', state: 'active' }] };
  }
  if (parts[3] === 'contents')
    return 'on:\n  workflow_dispatch:\njobs:\n  d:\n    steps:\n      - run: mise run deploy\n';
  if (parts[4] === 'workflows') {
    return { workflow_runs: runs.filter((r) => r.repo === parts[2] && r.status === 'completed').map(apiRun) };
  }
  if (url.pathname.endsWith('/actions/runs')) {
    return { workflow_runs: runs.filter((r) => r.repo === parts[2]).map(apiRun) };
  }
  return {};
}
