import Link from 'next/link';
import { AutoRefresh } from '@/cards/auto-refresh';
import { MachineFilter } from '@/cards/machine-filter';
import { LanguagePicker } from '@/i18n/board-language';
import type { buildPageData, Query } from '@/status/builds-page-data';

const keptQuery = (query: Query) =>
  Object.fromEntries(
    ['tab', 'repo', 'days'].flatMap((key) => (typeof query[key] === 'string' ? [[key, query[key]]] : [])),
  ) as Record<string, string>;

type PageData = Awaited<ReturnType<typeof buildPageData>>;
export function StatusHeader({ d, tab }: { d: PageData; tab: 'status' | 'trends' }) {
  return (
    <header className="topbar">
      <div className="topbar-in">
        <h1 className="sr-only">Local CI</h1>
        <Link className="brand" href="/">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 12h4l2-5 4 10 2-5h4" />
          </svg>
          Local CI
        </Link>
        <LanguagePicker />
        {tab === 'trends' && <MachineFilter pick={d.machine} query={keptQuery(d.query)} />}
        <AutoRefresh renderedAt={new Date(d.now).toISOString()} />
      </div>
    </header>
  );
}
