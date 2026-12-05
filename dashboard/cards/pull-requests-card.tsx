import { formatDuration } from '@/status/durations';
import { formatAge, toneOfRun } from '@/status/headline';
import type { MyPullRequest } from '@/status/org-types';
import { activeStatuses } from '@/status/placement';
import { durationProgress } from '@/status/progress';
import { kindNames } from '@/status/runner-kind';
import type { RunRow } from './latest-runs-table';
import { Icon, resultOf } from './icons';
import { RunControls } from './run-controls';

type Group = { pr: MyPullRequest; runs: RunRow[] };

function groupsOf(prs: MyPullRequest[], runs: RunRow[]): Group[] {
  return prs.map((pr) => {
    const related = runs.filter((run) =>
      run.repo === pr.repo && run.pullRequests.some((item) => item.number === pr.number),
    );
    const latest = new Map<string, RunRow>();
    for (const run of related.toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
      if (!latest.has(run.workflow)) latest.set(run.workflow, run);
    }
    return { pr, runs: [...latest.values()].sort((a, b) => a.workflow.localeCompare(b.workflow)) };
  });
}

function eta(run: RunRow, now: number): string {
  if (run.place === 'waiting') return `Queued · ${formatAge(run.createdAt, now)}`;
  if (run.status === 'completed') return run.tookMs === null ? 'Finished' : `Took ${formatDuration(run.tookMs)}`;
  if (run.tookMs !== null && run.usual?.medianMs)
    return durationProgress(run.tookMs, run.usual.medianMs).time ?? 'Running';
  return `Started ${formatAge(run.startedAt ?? run.createdAt, now)}`;
}

function location(run: RunRow): string {
  if (run.place === 'local') return 'This PC';
  if (run.place === 'waiting') return `Waiting for ${run.machines.map((kind) => kindNames[kind]).join(', ') || 'a runner'}`;
  return run.machines.map((kind) => kindNames[kind]).join(', ') || 'Other runner';
}

function summary(runs: RunRow[]): string {
  const failed = runs.filter((run) => toneOfRun(run) === 'bad').length;
  const building = runs.filter((run) => run.status === 'in_progress').length;
  const waiting = runs.filter((run) => activeStatuses.has(run.status) && run.status !== 'in_progress').length;
  const passed = runs.filter((run) => run.conclusion === 'success').length;
  return [
    failed && `${failed} failed`,
    building && `${building} building`,
    waiting && `${waiting} waiting`,
    passed && `${passed} passed`,
  ].filter(Boolean).join(' · ') || 'Checks not started';
}

export function PullRequestsCard({
  pullRequests, runs, now, error,
}: { pullRequests: MyPullRequest[]; runs: RunRow[]; now: number; error: string | null }) {
  const groups = groupsOf(pullRequests, runs);
  return (
    <section className="card" aria-labelledby="my-prs-title">
      <div className="card-head">
        <h2 id="my-prs-title">My pull requests</h2>
        <span className="muted small">{pullRequests.length} open</span>
      </div>
      {error && <p className="muted small" role="status">Could not load your PR list. Check GitHub account access.</p>}
      {groups.length ? (
        <ul className="rows pr-groups">
          {groups.map(({ pr, runs: pipelines }) => (
            <li className="pr-group" key={`${pr.repo}#${pr.number}`}>
              <div className="pr-heading">
                <a href={pr.url} target="_blank" rel="noreferrer"><strong>{pr.repo} #{pr.number}</strong> · {pr.title}</a>
                <span className="muted small">{summary(pipelines)}</span>
              </div>
              {pipelines.length ? (
                <ul className="pr-pipelines">
                  {pipelines.map((run) => {
                    const result = resultOf(run.status, run.conclusion);
                    const active = activeStatuses.has(run.status);
                    return (
                      <li key={run.id}>
                        <span className={`pill ${toneOfRun(run)}`} title={result.hint}>
                          <Icon name={result.icon} /> {result.text}
                        </span>
                        <a href={run.url} target="_blank" rel="noreferrer">{run.workflow}</a>
                        <span className="muted small">{location(run)}</span>
                        <span className="muted small">{eta(run, now)}</span>
                        <RunControls
                          repo={run.repo}
                          runId={run.id}
                          active={active}
                          status={run.status}
                          conclusion={run.conclusion}
                          label={`the ${run.repo} / ${run.workflow} pipeline for PR ${pr.number}`}
                          showPurge={false}
                        />
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="muted small">No pipeline run linked to this PR yet.</p>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <p><strong>{error ? 'PR status unavailable.' : 'No open pull requests.'}</strong>{' '}
            <span className="muted">Open PRs authored by the signed-in GitHub account appear here with each pipeline, runner and estimated time left.</span>
          </p>
        </div>
      )}
    </section>
  );
}
