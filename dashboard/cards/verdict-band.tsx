import type { Verdict, VerdictNumbers } from '@/status/verdict';
import { Icon, type IconName } from './icons';
import { Sparkline } from './sparkline';

const icons: Record<Verdict['tone'], IconName> = { ok: 'fine', busy: 'running', warn: 'alert', bad: 'down' };
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The answer to "is CI fine", the line under it, and four numbers with their meaning. */
export function VerdictBand({ verdict, line, numbers }: { verdict: Verdict; line: string; numbers: VerdictNumbers }) {
  const { building, waiting, failedDay, share, shareBefore } = numbers;
  const change =
    share === null || shareBefore === null
      ? 'no runs to compare'
      : Math.round(share * 100) === Math.round(shareBefore * 100)
        ? 'same as the 7 days before'
        : `${share > shareBefore ? 'up' : 'down'} ${Math.abs(Math.round((share - shareBefore) * 100))} pts on the 7 days before`;
  const worse = share !== null && shareBefore !== null && Math.round(share * 100) > Math.round(shareBefore * 100);
  return (
    <section className={`verdict ${verdict.tone}`} aria-labelledby="verdict-title">
      <div className="verdict-main">
        <span className="verdict-icon">
          <Icon name={icons[verdict.tone]} />
        </span>
        <div>
          <h1 id="verdict-title">{verdict.title}</h1>
          <p className="verdict-line">{line}</p>
        </div>
      </div>
      <dl className="stats">
        <div className="stat">
          <dt>Building now</dt>
          <dd className="stat-value">{building}</dd>
          <dd className="stat-note">{building === 1 ? 'job on a runner' : 'jobs on runners'}</dd>
        </div>
        <div className={`stat${waiting ? ' warn' : ''}`}>
          <dt>Waiting</dt>
          <dd className="stat-value">{waiting}</dd>
          <dd className="stat-note">{waiting ? 'for a free runner' : 'no queue'}</dd>
        </div>
        <div className={`stat${failedDay ? ' warn' : ''}`}>
          <dt>Failed, last 24 h</dt>
          <dd className="stat-value">{failedDay}</dd>
          <dd className="stat-note">{failedDay ? 'runs, see Trends for the steps' : 'no failed run'}</dd>
        </div>
        <div className={`stat${worse ? ' warn' : ''}`}>
          <dt>Failed share, 7 days</dt>
          <dd className="stat-value">
            {share === null ? '–' : percent(share)}
            <Sparkline points={numbers.line} label={`Failed share a day over 14 days, ${change}`} format={percent} />
          </dd>
          <dd className="stat-note">{change}</dd>
        </div>
      </dl>
    </section>
  );
}
