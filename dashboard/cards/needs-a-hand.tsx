import type { Fix, Problem } from '@/status/verdict';
import { CopyButton } from './copy-button';
import { Icon } from './icons';
import { RetryRunButtons } from './retry-run-buttons';

/** Each open problem, the worst first, with its fix as a button. */
export function NeedsAHand({ problems }: { problems: Problem[] }) {
  return (
    <section className="card needs" aria-labelledby="needs-title">
      <div className="card-head">
        <h2 id="needs-title">Needs a hand</h2>
        {problems.length > 0 && <span className="count">{problems.length}</span>}
      </div>
      {problems.length ? (
        <ul className="rows">
          {problems.map((problem) => (
            <li key={problem.key} className={`problem ${problem.tone}`}>
              <Icon name={problem.tone === 'bad' ? 'down' : 'alert'} />
              <div className="problem-text">
                <strong>{problem.title}</strong>
                <span className="muted small">{problem.detail}</span>
                {commandOf(problem) && <code className="command small">{commandOf(problem)}</code>}
              </div>
              <div className="fixes">
                {problem.fixes.map((fix) =>
                  fix.kind === 'copy' ? (
                    <CopyButton key="copy" label={fix.label} text={fix.text} />
                  ) : fix.kind === 'retry' ? (
                    <RetryRunButtons
                      key="retry"
                      repo={fix.repo}
                      runId={fix.runId}
                      label={fix.label}
                      includeFailedJobs
                    />
                  ) : (
                    <a key="open" className="action" href={fix.href} target="_blank" rel="noreferrer">
                      <Icon name="external" />
                      {fix.label}
                    </a>
                  ),
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <Icon name="fine" />
          <p>
            <strong>Nothing needs a hand.</strong>{' '}
            <span className="muted">A failed run, a stopped runner or a long wait shows up here, with its fix.</span>
          </p>
        </div>
      )}
    </section>
  );
}

const commandOf = (problem: Problem) =>
  problem.fixes.find((fix): fix is Extract<Fix, { kind: 'copy' }> => fix.kind === 'copy')?.text;
