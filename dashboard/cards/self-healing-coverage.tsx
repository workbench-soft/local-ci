import type { HealingSnapshot } from '@/status/self-heal-view';
import { Icon } from './icons';
export function SelfHealingCoverage({
  gaps,
  total,
  base,
  age,
}: {
  gaps: HealingSnapshot['coverage'];
  total: number;
  base: string;
  age: (at: number) => string;
}) {
  return (
    <details className="fold small" open={gaps.length > 0}>
      <summary>
        Validation coverage ({total} repositories audited, {gaps.length} with gaps)
      </summary>
      <p className="muted">
        Repositories with recent runs are audited gradually. Missing manual triggers can block verification on a repair
        branch.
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
  );
}
