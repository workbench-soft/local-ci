import { CancellationHistory } from '@/cards/cancellation-history';
import { CloudCard } from '@/cards/cloud-card';
import { ColorKey } from '@/cards/machine-filter';
import { LiveJobsCard } from '@/cards/live-jobs-card';
import { PullRequestsCard } from '@/cards/pull-requests-card';
import { StorageCleanupButton } from '@/cards/storage-cleanup-button';
import { SystemDetails } from '@/cards/system-details';
import { TabBody, TabSwitch } from '@/cards/tab-switch';
import { TrendsView } from '@/cards/trends/trends-view';
import { buildPageData, type Query } from '@/status/builds-page-data';
import { StatusHeader } from '@/cards/status-header';
import { routerState } from '@/status/cloud-router';

export const dynamic = 'force-dynamic';

export default async function StatusPage({ searchParams }: { searchParams: Promise<Query> }) {
  const d = await buildPageData(searchParams);
  const tab = d.query.tab === 'trends' ? 'trends' : 'status';
  return (
    <TabSwitch tab={tab}>
      <StatusHeader d={d} tab={tab} />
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
              <CloudCard state={routerState()} now={d.now} />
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
