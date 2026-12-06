import { org, ago } from './fake-github-env.ts';
import { steps, checkSteps, releaseSteps, type Run } from './fake-github-run-types.ts';

export const apiRun = (r: Run) => ({
  id: r.id,
  workflow_id: r.name === 'Checks' ? 1 : 2,
  name: r.name,
  display_title: r.title,
  head_branch: [201, 601, 102].includes(r.id) ? 'feat/demo-change' : 'main',
  event: [201, 601, 102].includes(r.id) ? 'pull_request' : r.event,
  status: r.status,
  conclusion: r.conclusion,
  created_at: ago(r.minutes),
  run_started_at: ago(r.minutes),
  updated_at: ago(r.status === 'completed' ? r.minutes - r.took : 0),
  html_url: `https://github.com/${org}/${r.repo}/actions/runs/${r.id}`,
  pull_requests: ({ 201: 19, 601: 27, 102: 8 } as Record<number, number>)[r.id]
    ? [{ number: ({ 201: 19, 601: 27, 102: 8 } as Record<number, number>)[r.id] }]
    : [],
});
export const apiJobs = (r: Run) => [
  {
    id: r.id * 10,
    name: r.name === 'Checks' ? 'checks' : 'release',
    status: r.status,
    conclusion: r.conclusion,
    runner_name: r.runner,
    labels: r.labels,
    started_at: r.status === 'queued' ? null : ago(r.minutes),
    completed_at: r.status === 'completed' ? ago(r.minutes - r.took) : null,
    html_url: `https://github.com/${org}/${r.repo}/actions/runs/${r.id}/job/${r.id * 10}`,
    steps: steps(r.name === 'Checks' ? checkSteps : releaseSteps, r.done, r.failed),
  },
];
export const release = (app: string, name: string, minutes: number) => ({
  tag_name: `${app}-v2026.11.02.1`,
  name: `${name} v2026.11.02.1`,
  html_url: `https://github.com/${org}/${org}.github.io/releases/tag/${app}-v2026.11.02.1`,
  created_at: ago(minutes),
  published_at: ago(minutes),
  assets: [
    { name: `${name.replace(' ', '')}-2026.11.02.1-android.apk`, browser_download_url: 'https://example.com/app.apk' },
  ],
  body_html: '<ul><li>New: sort the weekly shop by aisle</li></ul>',
});
