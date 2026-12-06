import Link from 'next/link';
import { AutoRefresh } from '@/cards/auto-refresh';
import { MachineFilter } from '@/cards/machine-filter';
import { TabLinks } from '@/cards/tab-switch';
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
        <Link className="brand" href="/">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 12h4l2-5 4 10 2-5h4" />
          </svg>
          Local CI
        </Link>
        <TabLinks
          links={[
            { tab: 'status', href: '/', label: 'Builds' },
            {
              tab: 'trends',
              href: '/?tab=trends',
              label: (
                <>
                  Trends
                  {d.failRate !== null && (
                    <span
                      className={`count${d.failRate >= 0.25 ? ' warn' : ''}`}
                      title="Failed runs of the last 7 days"
                    >
                      {Math.round(d.failRate * 100)}% failed
                    </span>
                  )}
                </>
              ),
            },
          ]}
        />
        {tab === 'trends' && <MachineFilter pick={d.machine} query={keptQuery(d.query)} />}
        <AutoRefresh renderedAt={new Date(d.now).toISOString()} />
      </div>
    </header>
  );
}
