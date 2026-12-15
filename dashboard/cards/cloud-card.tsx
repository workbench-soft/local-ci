import { formatAge } from '@/status/headline';
import type { RouterState } from '@/status/cloud-router';
import { readCloudPolicy } from '@/status/cloud-policy-store';
import { CloudProviderControls } from './cloud-provider-controls';
import { CloudQuotas } from './cloud-quotas';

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
          <CloudQuotas state={state} now={now} policy={snapshot.policy} />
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
