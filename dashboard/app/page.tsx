import Link from 'next/link';
import { AutoRefresh } from '@/cards/auto-refresh';
import { CancellationHistory } from '@/cards/cancellation-history';
import { ColorKey, MachineFilter } from '@/cards/machine-filter';
import { LiveJobsCard } from '@/cards/live-jobs-card';
import { PullRequestsCard } from '@/cards/pull-requests-card';
import { StorageCleanupButton } from '@/cards/storage-cleanup-button';
import { SystemDetails } from '@/cards/system-details';
import { TabBody, TabLinks, TabSwitch } from '@/cards/tab-switch';
import { TrendsView } from '@/cards/trends/trends-view';
import { buildPageData, type Query } from '@/status/builds-page-data';
import { routerState } from '@/status/cloud-router';

const keptQuery = (query: Query) =>
  Object.fromEntries(
    ['tab', 'repo', 'days'].flatMap((key) => (typeof query[key] === 'string' ? [[key, query[key]]] : [])),
  ) as Record<string, string>;

export const dynamic = 'force-dynamic';

export default async function StatusPage({ searchParams }: { searchParams: Promise<Query> }) {
  const d = await buildPageData(searchParams);
  const tab = d.query.tab === 'trends' ? 'trends' : 'status';
  return (
    <TabSwitch tab={tab}>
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
      <main>
        <TabBody tab={tab}>
          {tab === 'trends' ? (
            <TrendsView state={d.history} repo={d.trendRepo} days={d.trendDays} now={d.now} />
          ) : (
            <div className="stack">
              {d.org.ok ? (
                <>
                  <LiveJobsCard
                    title="Building on this PC"
                    jobs={d.allLive.filter((job) => job.place === 'local')}
                    slots={[]}
                    now={d.now}
                    showSlots={false}
                  />
                  <LiveJobsCard
                    title="Other runners"
                    jobs={d.allLive.filter((job) => job.place !== 'local')}
                    slots={[]}
                    now={d.now}
                    showSlots={false}
                  />
                </>
              ) : (
                <section className="card" role="status">
                  <h2>Build status unavailable</h2>
                  <p className="muted">{d.org.error}</p>
                </section>
              )}
              <PullRequestsCard pullRequests={d.pullRequests} runs={d.rows} now={d.now} error={d.pullRequestsError} />
              <SystemDetails
                problems={d.problems}
                healing={d.healing}
                runs={d.rows}
                pc={d.pc}
                org={d.org}
                jobs={d.allLive}
                count={d.count}
                now={d.now}
                machine={d.machine}
                machines={d.machines}
                cloud={routerState()}
              />
            </div>
          )}
        </TabBody>
        <details className="card housekeeping">
          <summary className="card-head">
            <h2>Housekeeping</h2>
            <span className="muted small">Storage, cancellations and legend</span>
          </summary>
          <StorageCleanupButton />
          <CancellationHistory entries={[...d.cancels.values()]} />
          <ColorKey />
          <p className="muted small">Apps and sites live in Archon, on its Apps and Sites pages.</p>
        </details>
      </main>
    </TabSwitch>
  );
}
