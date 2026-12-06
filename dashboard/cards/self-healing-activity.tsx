import type { HealingSnapshot } from '@/status/self-heal-view';
import { Icon } from './icons';
export function SelfHealingActivity({
  snapshot,
  base,
  age,
}: {
  snapshot: HealingSnapshot;
  base: string;
  age: (at: number) => string;
}) {
  return (
    <>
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
    </>
  );
}
