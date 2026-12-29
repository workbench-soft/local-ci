import { PriorityButton } from './priority-button';
import { useTranslation } from 'react-i18next';
import type { BoardJob } from '@/status/board';
import { RunControls } from './run-controls';

function elapsed(ms: number, lang: string) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const unit = minutes >= 60 ? 'hour' : minutes ? 'minute' : 'second';
  const amount = minutes >= 60 ? Math.floor(minutes / 60) : minutes || Math.max(0, Math.floor(ms / 1000));
  return new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'short' }).format(amount);
}

export function LiveJobRow({ job, now }: { job: BoardJob; now: number }) {
  const { t, i18n } = useTranslation();
  const labels = job.labels.filter((l) => l !== 'self-hosted').join(', ');
  const where =
    job.runnerName ||
    (labels && job.place === 'waiting' && job.section !== 'unknown' ? t('need') + ' · ' + labels : t('missing'));
  const steps = job.steps;
  const distinct = job.name && job.name.toLowerCase() !== job.workflow.toLowerCase();
  return (
    <li className="job board-row">
      <div className="job-main">
        <span className={'pill ' + job.type}>{t(job.type)}</span>
        <div className="job-title">
          <a href={job.url} target="_blank" rel="noreferrer">
            {job.repo}
          </a>
          <span className="small muted">
            {job.workflow}
            {distinct && ' · ' + job.name}
          </span>
          {steps?.current && (
            <span className="small muted board-step">
              {Math.min(steps.done + 1, steps.total)}/{steps.total} · {steps.current}
            </span>
          )}
        </div>
        <strong className="board-host">{where}</strong>
        <time className="small muted" dateTime={job.since}>
          {elapsed(now - Date.parse(job.since), i18n.language)}
        </time>
      </div>
      <div className="board-actions">
        {job.priority && <PriorityButton job={job} phase={job.priority} />}
        <RunControls
          repo={job.repo}
          runId={job.runId}
          active
          showPurge={false}
          stopText={t('stop')}
          label={job.repo + ' / ' + job.workflow}
        />
      </div>
    </li>
  );
}
