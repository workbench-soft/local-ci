import Link from 'next/link';
import { cookies } from 'next/headers';
import { AutoRefresh } from '@/cards/auto-refresh';
import { CancellationHistory } from '@/cards/cancellation-history';
import { ColorKey, MachineFilter } from '@/cards/machine-filter';
import { LiveJobsCard } from '@/cards/live-jobs-card';
import { PullRequestsCard } from '@/cards/pull-requests-card';
import { StorageCleanupButton } from '@/cards/storage-cleanup-button';
import { SystemDetails } from '@/cards/system-details';
import { TabBody, TabLinks, TabSwitch } from '@/cards/tab-switch';
import { TrendsView } from '@/cards/trends/trends-view';
import { readCancels } from '@/status/cancel-log';
import { routerState } from '@/status/cloud-router';
import { runDuration } from '@/status/durations';
import { failureOf, fetchOrgStatus } from '@/status/org-status';
import { liveJobs, localRunnerNames, placeOfRun, idleWhileQueued } from '@/status/placement';
import { releasesByRun } from '@/status/releases';
import { readRunHistory } from '@/status/run-history';
import { statsKey, workflowStats, recentFailRate } from '@/status/run-stats';
import { computeTrends } from '@/status/trends';
import { machineCookie, machineOf, touches } from '@/status/machine-filter';
import { kindsOfRun } from '@/status/runner-kind';
import { readRunnerCount, readThisPc } from '@/status/this-pc';
import { readHealingSnapshot } from '@/status/self-heal-view';
import { problemsOf } from '@/status/verdict';
import type { RunRow } from '@/cards/latest-runs-table';

const keptQuery = (query: Record<string, string | string[] | undefined>) =>
  Object.fromEntries(
    ['tab', 'repo', 'days'].flatMap((key) => (typeof query[key] === 'string' ? [[key, query[key]]] : [])),
  ) as Record<string, string>;

export const dynamic = 'force-dynamic';

export default async function StatusPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [pc, org, count, query, cancels, jar, healing] = await Promise.all([
    readThisPc(), fetchOrgStatus({ viewer: true }), readRunnerCount(), searchParams,
    readCancels(), cookies(), readHealingSnapshot(),
  ]);
  const machine = machineOf(query.machine, jar.get(machineCookie)?.value);
  const tab = query.tab === 'trends' ? 'trends' : 'status';
  const fullHistory = await readRunHistory();
  const history = {
    ...fullHistory,
    history: { ...fullHistory.history, runs: fullHistory.history.runs.filter((run) => touches(run.jobs?.kinds, machine)) },
  };
  const stats = workflowStats(fullHistory.history.runs, Date.now());
  const failRate = recentFailRate(history.history.runs, Date.now());
  const trendDays = [7, 30, 90].includes(Number(query.days)) ? Number(query.days) : 30;
  const trendRepo = typeof query.repo === 'string' && query.repo ? query.repo : null;
  const now = Date.now();
  const local = localRunnerNames(pc);
  const allRuns = org.ok ? org.runs : [];
  const allLive = liveJobs(allRuns, local);
  const stuck = idleWhileQueued(org.ok ? org.runners : null, local, allLive, now);
  const problems = problemsOf(pc, org, allLive, stuck, now, healing);
  const releaseOf = releasesByRun(allRuns, org.ok ? org.releases : []);
  const rows: RunRow[] = allRuns.map((run) => {
    const { jobs, updatedAt, ...row } = run;
    return {
      ...row, tookMs: runDuration(run, now), place: placeOfRun(run, local),
      release: releaseOf.get(run.id) ?? null, failure: failureOf(run),
      machines: kindsOfRun(jobs, local), cancellation: cancels.get(run.id) ?? null,
      usual: stats.get(statsKey(run.repo, run.workflow)) ?? null,
    };
  });
  const pullRequests = org.ok ? org.pullRequests ?? [] : [];
  const pullRequestsError = org.ok ? org.pullRequestsError ?? null : org.error;
  const machineTrends = computeTrends(history.history.runs, { now, days: 14 }).machines;
  return (
    <TabSwitch tab={tab}>
      <header className="topbar">
        <div className="topbar-in">
          <Link className="brand" href="/">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h4l2-5 4 10 2-5h4" /></svg>
            Local CI
          </Link>
          <TabLinks links={[
            { tab: 'status', href: '/', label: 'Builds' },
            { tab: 'trends', href: '/?tab=trends', label: (
              <>Trends{failRate !== null && <span className={`count${failRate >= 0.25 ? ' warn' : ''}`} title="Failed runs of the last 7 days">{Math.round(failRate * 100)}% failed</span>}</>
            ) },
          ]} />
          {tab === 'trends' && <MachineFilter pick={machine} query={keptQuery(query)} />}
          <AutoRefresh renderedAt={new Date(now).toISOString()} />
        </div>
      </header>
      <main>
        <TabBody tab={tab}>
          {tab === 'trends' ? (
            <TrendsView state={history} repo={trendRepo} days={trendDays} now={now} />
          ) : (
            <div className="stack">
              {org.ok ? (
                <>
                  <LiveJobsCard
                    title="Building on this PC"
                    jobs={allLive.filter((job) => job.place === 'local')}
                    slots={[]} now={now} showSlots={false}
                  />
                  <LiveJobsCard
                    title="Other runners"
                    jobs={allLive.filter((job) => job.place !== 'local')}
                    slots={[]} now={now} showSlots={false}
                  />
                </>
              ) : (
                <section className="card" role="status">
                  <h2>Build status unavailable</h2>
                  <p className="muted">{org.error}</p>
                </section>
              )}
              <PullRequestsCard pullRequests={pullRequests} runs={rows} now={now} error={pullRequestsError} />
              <SystemDetails
                problems={problems} healing={healing} runs={rows} pc={pc} org={org} jobs={allLive}
                count={count} now={now} machine={machine} machines={machineTrends}
                cloud={routerState()}
              />
            </div>
          )}
        </TabBody>
        <details className="card housekeeping">
          <summary className="card-head"><h2>Housekeeping</h2><span className="muted small">Storage, cancellations and legend</span></summary>
          <StorageCleanupButton />
          <CancellationHistory entries={[...cancels.values()]} />
          <ColorKey />
          <p className="muted small">Apps and sites live in Archon, on its Apps and Sites pages.</p>
        </details>
      </main>
    </TabSwitch>
  );
}
