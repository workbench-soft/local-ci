import type { ComponentProps } from 'react';
import { LatestRunsTable, type RunRow } from './latest-runs-table';
import { NeedsAHand } from './needs-a-hand';
import { RunnersCard } from './runners-card';
import { SelfHealingCard } from './self-healing-card';

type RunnerProps = ComponentProps<typeof RunnersCard>;

export function SystemDetails({
  problems,
  healing,
  runs,
  ...runners
}: Pick<RunnerProps, 'pc' | 'org' | 'jobs' | 'count' | 'now' | 'machine' | 'machines'> & {
  problems: ComponentProps<typeof NeedsAHand>['problems'];
  healing: ComponentProps<typeof SelfHealingCard>['snapshot'];
  runs: RunRow[];
}) {
  return (
    <details className="card system-details">
      <summary className="card-head">
        <h2>System details</h2>
        <span className="muted small">AutoHeal, runner health and diagnostics</span>
      </summary>
      <div className="stack">
        <NeedsAHand problems={problems} />
        <SelfHealingCard snapshot={healing} now={runners.now} />
        <LatestRunsTable runs={runs} now={runners.now} />
        <RunnersCard {...runners} />
      </div>
    </details>
  );
}
