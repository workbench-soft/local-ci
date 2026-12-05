import type { RunnerSlot } from '@/status/placement';
import { canStartRunner } from '@/status/verdict-types';

/** Local runner state, with a start hint only for a task known to be ready. */
export function RunnerChips({ slots }: { slots: RunnerSlot[] }) {
  const runners = slots.flatMap(({ runner, job }) => (runner ? [{ runner, building: Boolean(job) }] : []));
  if (!runners.length) return null;
  return (
    <div className="runner-chips small">
      <span className="muted">Runners of this PC</span>
      {runners.map(({ runner, building }) => {
        const state = !runner.listener ? 'stopped' : building || runner.worker ? 'building' : 'idle';
        return (
          <span
            key={runner.folder}
            className={`pill ${state === 'stopped' ? 'danger' : state === 'building' ? 'going' : 'ok'}`}
            title={
              canStartRunner(runner)
                ? 'Needs a hand holds the start command.'
                : state === 'stopped'
                  ? 'Check Runners → Details and inspect the runner logs.'
                  : undefined
            }
          >
            {runner.name ?? runner.folder} · {state}
          </span>
        );
      })}
    </div>
  );
}
