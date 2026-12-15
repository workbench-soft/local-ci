import { formatAge } from '@/status/headline';
import type { RouterState } from '@/status/cloud-router';
import { readCloudPolicy } from '@/status/cloud-policy-store';
import { CloudProviderControls } from './cloud-provider-controls';
import { Minutes } from './cloud-meter';

const laneText = (labels: string[]) =>
  labels.includes('oracle')
    ? 'Oracle'
    : labels.some((label) => label.startsWith('blacksmith'))
      ? 'Blacksmith'
      : labels.some((label) => /^(ubuntu|windows)-/.test(label))
        ? 'GitHub'
        : 'This PC';

/** Where new jobs go now, and why: Blacksmith, then Oracle, then GitHub, then this PC. */
export async function CloudCard({ state, now }: { state: RouterState; now: number }) {
  const snapshot = await readCloudPolicy();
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
      <CloudProviderControls snapshot={snapshot} />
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
                {!snapshot.policy.blacksmith
                  ? 'Paused by organization policy'
                  : !state.blacksmithInstalled
                  ? 'Off: the app is not installed in the org'
                  : state.blacksmithDownUntil > now
                    ? `Off until ${new Date(state.blacksmithDownUntil).toLocaleTimeString()}: a job waited on it over 5 min`
                    : left === null
                      ? 'Counting this month'
                      : `${left} of ${state.budget} min left this month`}
              </span>
            </div>
            {snapshot.policy.blacksmith && state.blacksmithInstalled && left !== null && (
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
                {!snapshot.policy.oracle
                  ? 'Paused by organization policy'
                  : state.oracleOnline
                    ? 'Online, takes light jobs when Blacksmith is unavailable'
                    : 'No Oracle runner online'}
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="empty">
          <p>
            <strong>No routes applied by this server yet.</strong>{' '}
            <span className="muted">The active built server applies the organization policy.</span>
          </p>
        </div>
      )}
      <details className="fold small">
        <summary>How it routes</summary>
        <p className="muted">
          Enabled providers are tried in order: Blacksmith, Oracle, GitHub within its budget, then this PC. The
          page server sets CI_RUNNER, CI_HEAVY_RUNNER and CI_WINDOWS_RUNNER in each private repo, which the workflows
          read. GitHub counts Windows minutes twice and macOS ten times. Jobs move to this PC at {state.githubStop}{' '}
          GitHub minutes, so a running build finishes before GitHub cancels it.
        </p>
      </details>
      {state.error && <p className="banner danger small">{state.error}</p>}
    </section>
  );
}
