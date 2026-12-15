import type { RouterState } from '@/status/cloud-router';
import type { CloudPolicy } from '@/status/cloud-policy';
import { Minutes } from './cloud-meter';

export function CloudQuotas({ state, now, policy }: { state: RouterState; now: number; policy: CloudPolicy }) {
  const left = state.used === null ? null : Math.max(state.budget - state.used, 0);
  const githubTotal = state.githubUsed === null ? null : state.githubUsed + state.githubRunning;
  return (
    <>
      <div className="quota">
        <div className="quota-head">
          <strong>Blacksmith</strong>
          <span className="muted small">
            {!policy.blacksmith
              ? 'Paused by organization policy'
              : !state.blacksmithInstalled
                ? 'Off: no active app installation in the org'
                : state.blacksmithDownUntil > now
                  ? `Off until ${new Date(state.blacksmithDownUntil).toLocaleTimeString()}: a job waited on it over 5 min`
                  : left === null
                    ? 'Counting this month'
                    : `${left} of ${state.budget} min left this month`}
          </span>
        </div>
        {policy.blacksmith && state.blacksmithInstalled && left !== null && (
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
            {!policy.oracle
              ? 'Paused by organization policy'
              : state.oracleOnline
                ? 'Online, takes light jobs when Blacksmith is unavailable'
                : 'No Oracle runner online'}
          </span>
        </div>
      </div>
    </>
  );
}
