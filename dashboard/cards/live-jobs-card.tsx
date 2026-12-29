'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import type { board, Section } from '@/status/board';
import { LiveJobRow } from './live-job-row';

export function LiveJobsCard({ data, now }: { data: ReturnType<typeof board> | null; now: number }) {
  const { t } = useTranslation();
  if (!data)
    return (
      <section className="card">
        <h2>{t('here')}</h2>
        <p className="banner warn" role="status">
          {t('unavailable')}
        </p>
      </section>
    );
  return (['urgent', 'here', 'away', 'unknown', 'waiting'] as Section[]).map((section) => {
    const jobs = data.rows.filter((j) => j.section === section);
    const busy = section === 'here' ? data.busy : [];
    const count = jobs.length + busy.length;
    if (!count && section !== 'here' && section !== 'away') return null;
    const list = (
      <ul className="rows">
        {jobs.map((job) => (
          <LiveJobRow key={job.key} job={job} now={now} />
        ))}
        {busy.map((name) => (
          <li className="job-title" key={name}>
            <strong>{name}</strong>
            <span className="muted">{t('busy')}</span>
          </li>
        ))}
      </ul>
    );
    if (section === 'waiting')
      return (
        <BoardFold key={section} label="waiting" count={count}>
          {list}
        </BoardFold>
      );
    return (
      <section className={'card board ' + section} key={section} aria-labelledby={'board-' + section}>
        <div className="card-head">
          <h2 id={'board-' + section}>{t(section)}</h2>
          <span className="count">{count}</span>
        </div>
        {count ? list : <p className="muted">{t('empty')}</p>}
      </section>
    );
  });
}

export function BoardFold({
  label,
  count,
  children,
}: {
  label: 'prs' | 'cloud' | 'waiting';
  count?: number;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <details className={'fold board-fold ' + label}>
      <summary>
        {t(label)} {count !== undefined && <span className="count">{count}</span>}
      </summary>
      {children}
    </details>
  );
}
export function TrendsLink() {
  const { t } = useTranslation();
  return (
    <Link className="board-link" href="/?tab=trends">
      {t('trends')}
    </Link>
  );
}
