import { activeHealing, type HealingSnapshot } from '@/status/self-heal-view';
import { formatAge } from '@/status/headline';
import { orgName } from '@/status/settings';
import { Icon } from './icons';

const labels = {
  preparing: 'Preparing fix',
  verifying: 'Verifying PR',
  blocked: 'Needs attention',
  merged: 'Merged',
} as const;

export function SelfHealingCard({ snapshot, now }: { snapshot: HealingSnapshot; now: number }) {
  const active = activeHealing(snapshot, now);
  const healthy = snapshot.heartbeat !== null && now - snapshot.heartbeat <= 20 * 60_000;
  const repairs = [...snapshot.repairs].sort((a, b) => b.created - a.created);
  const attention = snapshot.events.filter((event) => event.kind === 'attention');
  const gaps = snapshot.coverage.filter(
    (item) => item.unavailable || !item.checks.length || item.missingDispatch.length,
  );
  const base = 'https://github.com/' + orgName + '/';
  const age = (at: number) => formatAge(new Date(at).toISOString(), now);
  return (
    <section className="card" aria-labelledby="heal-title">
      <div className="card-head">
        <h2 id="heal-title">Self-healing CI</h2>
        <span className="muted small">
          {!snapshot.enabled
            ? 'Disabled'
            : healthy
              ? 'Active · checked ' + age(snapshot.heartbeat!)
              : 'Not confirmed running'}
        </span>
      </div>
      {snapshot.error && <p className="banner danger small">{snapshot.error}</p>}
      <p className="muted small">
        AI probe:{' '}
        {!snapshot.aiEnabled
          ? 'disabled'
          : snapshot.aiProbe?.status === 'passed'
            ? 'passed'
            : snapshot.aiProbe?.status === 'failed'
              ? 'failed — check local Claude authentication and version'
              : 'not confirmed'}{' '}
        · Exhaustion issues: {snapshot.noticesEnabled ? 'enabled for private repositories' : 'disabled'}
      </p>
      <p className="muted small">
        AI uses the logged-in Claude Code subscription, not an API key. Failing tests are read-only context;
        automatic patches can change eligible application source only.
      </p>
      <p className="muted small">
        {active.length} repairing · {repairs.filter((repair) => repair.phase === 'merged').length} merged ·{' '}
        {attention.length} recorded attention events
      </p>
      {!repairs.length && !snapshot.events.length && (
        <p className="muted small">
          No recovery attempts recorded yet. A successful release does not prove the controller has started.
        </p>
      )}
      {!!repairs.length && (
        <ul className="rows">
          {repairs.slice(0, 12).map((repair) => (
            <li key={repair.repo + repair.base} className="problem">
              <Icon name={repair.phase === 'merged' ? 'success' : repair.phase === 'blocked' ? 'alert' : 'running'} />
              <div className="problem-text">
                <strong>
                  {repair.repo} · {labels[repair.phase]}
                </strong>
                <span className="muted small">
                  {repair.kind ?? 'Repair'} · {repair.base.slice(0, 7)} · {age(repair.created)}
                </span>
                {repair.reason && <span className="muted small">{repair.reason}</span>}
              </div>
              {repair.pr && (
                <a className="action" href={base + repair.repo + '/pull/' + repair.pr} target="_blank" rel="noreferrer">
                  PR #{repair.pr} <Icon name="external" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      {!!snapshot.events.length && (
        <details className="fold small">
          <summary>Recovery activity ({snapshot.events.length})</summary>
          <ul className="rows">
            {snapshot.events.slice(0, 30).map((event) => (
              <li key={event.repo + event.runId + event.kind} className="problem">
                <Icon name={event.kind === 'attention' ? 'alert' : 'retry'} />
                <div className="problem-text">
                  <strong>
                    {event.repo} ·{' '}
                    {event.kind === 'attention' ? 'Needs attention' : event.kind === 'retry' ? 'Retried' : 'Dispatched'}
                  </strong>
                  <span className="muted small">
                    {event.detail} · {age(event.at)}
                  </span>
                  {event.kind === 'attention' &&
                    (snapshot.notices ?? [])
                      .filter((notice) => notice.repo === event.repo && notice.runId === event.runId)
                      .map((notice) => (
                        <span className="muted small" key={notice.runId}>
                          {notice.issue ? (
                            <a href={base + notice.repo + '/issues/' + notice.issue} target="_blank" rel="noreferrer">
                              Recovery issue #{notice.issue}
                            </a>
                          ) : (
                            'Issue delivery not confirmed'
                          )}
                        </span>
                      ))}
                </div>
                <a
                  className="action"
                  href={base + event.repo + '/actions/runs/' + event.runId}
                  target="_blank"
                  rel="noreferrer"
                >
                  Run <Icon name="external" />
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="fold small" open={gaps.length > 0}>
        <summary>
          Validation coverage ({snapshot.coverage.length} repositories audited, {gaps.length} with gaps)
        </summary>
        <p className="muted">
          Repositories with recent runs are audited gradually. Missing manual triggers can block verification on a
          repair branch.
        </p>
        <ul className="rows">
          {gaps.map((item) => (
            <li className="problem" key={item.repo}>
              <Icon name="alert" />
              <div className="problem-text">
                <strong>{item.repo}</strong>
                <span className="muted small">
                  {item.unavailable
                    ? 'Audit unavailable'
                    : item.checks.length
                      ? 'No dispatch: ' + item.missingDispatch.join(', ')
                      : 'No recognized validation workflow'}{' '}
                  · {age(item.at)}
                </span>
              </div>
              <a className="action" href={base + item.repo + '/actions'} target="_blank" rel="noreferrer">
                Workflows <Icon name="external" />
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
