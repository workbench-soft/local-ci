import { formatAge } from '@/status/headline';
import type { RouterState } from '@/status/cloud-router';

const laneText = (labels: string[]) =>
  labels.includes('oracle')
    ? 'Oracle'
    : labels.some((label) => label.startsWith('blacksmith'))
      ? 'Blacksmith'
      : labels.some((label) => /^(ubuntu|windows)-/.test(label))
        ? 'GitHub'
        : 'This PC';

/** A bar of minutes used against a limit, with the words beside it. */
function Minutes({ label, used, max, warnAt }: { label: string; used: number; max: number; warnAt: number }) {
  const share = Math.min(1, used / Math.max(1, max));
  return (
    <div
      className={`meter${used >= warnAt ? ' warn' : ''}`}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={used}
    >
      <span style={{ width: `${Math.round(share * 100)}%` }} />
    </div>
  );
}

/** Where new jobs go now, and why: Blacksmith, then Oracle, then GitHub, then this PC. */
export function CloudCard({ state, now }: { state: RouterState; now: number }) {
  const left = state.used === null ? null : Math.max(state.budget - state.used, 0);
  const githubTotal = state.githubUsed === null ? null : state.githubUsed + state.githubRunning;
  return (
    <section className="card" aria-labelledby="cloud-title">
      <div className="card-head">
        <h2 id="cloud-title">Cloud runners</h2>
        {state.routes && (
          <span className="muted small">
            checked {state.at ? formatAge(new Date(state.at).toISOString(), now) : 'not yet'}
          </span>
        )}
      </div>
      {state.routes ? (
        <>
          <dl className="lanes">
            {(
              [
                ['Light jobs', state.routes.light],
                ['Heavy jobs', state.routes.heavy],
                ['Windows jobs', state.routes.windows],
              ] as const
            ).map(([name, labels]) => (
              <div key={name} className="lane">
                <dt className="muted small">{name}</dt>
                <dd title={labels.join(', ')}>{laneText(labels)}</dd>
              </div>
            ))}
          </dl>
          <div className="quota">
            <div className="quota-head">
              <strong>Blacksmith</strong>
              <span className="muted small">
                {!state.blacksmithInstalled
                  ? 'Off: the app is not installed in the org'
                  : state.blacksmithDownUntil > now
                    ? `Off until ${new Date(state.blacksmithDownUntil).toLocaleTimeString()}: a job waited on it over 5 min`
                    : left === null
                      ? 'Counting this month'
                      : `${left} of ${state.budget} min left this month`}
              </span>
            </div>
            {state.blacksmithInstalled && left !== null && (
              <Minutes
                label="Blacksmith minutes used this month"
                used={state.used ?? 0}
                max={state.budget}
                warnAt={state.budget * 0.8}
              />
            )}
          </div>
          <div className="quota">
            <div className="quota-head">
              <strong>GitHub</strong>
              <span className="muted small">
                {githubTotal === null
                  ? 'Reading this month'
                  : `${githubTotal} of ${state.githubFree} free min used, ${state.githubRunning} running now`}
              </span>
            </div>
            {githubTotal !== null && (
              <Minutes
                label="GitHub minutes used this month"
                used={githubTotal}
                max={state.githubFree}
                warnAt={state.githubStop}
              />
            )}
          </div>
          <div className="quota">
            <div className="quota-head">
              <strong>Oracle</strong>
              <span className="muted small">
                {state.oracleOnline
                  ? 'Online, takes the light jobs once Blacksmith runs out'
                  : 'No Oracle runner online'}
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="empty">
          <p>
            <strong>The router is off in this copy.</strong>{' '}
            <span className="muted">It starts with the built page server, so pnpm dev shows no lanes.</span>
          </p>
        </div>
      )}
      <details className="fold small">
        <summary>How it routes</summary>
        <p className="muted">
          Jobs build on Blacksmith, then Oracle, then GitHub runners while their free minutes last, then on this PC. The
          page server sets CI_RUNNER, CI_HEAVY_RUNNER and CI_WINDOWS_RUNNER in each private repo, which the workflows
          read. GitHub counts Windows minutes twice and macOS ten times. Jobs move to this PC at {state.githubStop}{' '}
          GitHub minutes, so a running build finishes before GitHub cancels it.
        </p>
      </details>
      {state.error && <p className="banner danger small">{state.error}</p>}
    </section>
  );
}
