import type { MyPullRequest } from '@/status/org-types';
import { activeStatuses } from '@/status/placement';
import { Icon, resultOf } from './icons';
import { RunControls } from './run-controls';
import { groupPullRequests, pipelineEta, pipelineLocation, pipelineSummary } from './pull-requests-model';
import type { RunRow } from './latest-runs-table';

export function PullRequestsCard({
  pullRequests,
  runs,
  now,
  error,
}: {
  pullRequests: MyPullRequest[];
  runs: RunRow[];
  now: number;
  error: string | null;
}) {
  const groups = groupPullRequests(pullRequests, runs);
  return (
    <section className="card" aria-labelledby="my-prs-title">
      <div className="card-head">
        <h2 id="my-prs-title">My pull requests</h2>
        <span className="muted small">{pullRequests.length} open</span>
      </div>
      {error && (
        <p className="muted small" role="status">
          Could not load your PR list. Check GitHub account access.
        </p>
      )}
      {groups.length ? (
        <ul className="rows pr-groups">
          {groups.map(({ pr, runs: pipelines }) => (
            <li className="pr-group" key={`${pr.repo}#${pr.number}`}>
              <div className="pr-heading">
                <a href={pr.url} target="_blank" rel="noreferrer">
                  <strong>
                    {pr.repo} #{pr.number}
                  </strong>{' '}
                  · {pr.title}
                </a>
                <span className="muted small">{pipelineSummary(pipelines)}</span>
              </div>
              {pipelines.length ? (
                <ul className="pr-pipelines">
                  {pipelines.map((run) => {
                    const result = resultOf(run.status, run.conclusion);
                    const active = activeStatuses.has(run.status);
                    return (
                      <li key={run.id}>
                        <span className="pill" title={result.hint}>
                          <Icon name={result.icon} /> {result.text}
                        </span>
                        <a href={run.url} target="_blank" rel="noreferrer">
                          {run.workflow}
                        </a>
                        <span className="muted small">{pipelineLocation(run)}</span>
                        <span className="muted small">{pipelineEta(run, now)}</span>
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
              ) : (
                <p className="muted small">No pipeline run linked to this PR yet.</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <p>
            <strong>{error ? 'PR status unavailable.' : 'No open pull requests.'}</strong>{' '}
            <span className="muted">
              Open PRs authored by this GitHub account appear here with pipeline status, runner and estimated time left.
            </span>
          </p>
        </div>
      )}
    </section>
  );
}
