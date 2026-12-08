import { hostname } from 'node:os';
import { followerShare, leaderShare, quotaLow, setPageShare } from './github-budget.ts';
import { callGitHub, getJson, githubStatus } from './github-api.ts';
import { orgName } from './settings.ts';

// Each PC with runners ran the sweep, the router, self-heal and the Play tick, so every org-wide read and
// write happened once per PC. One PC holds this lease and runs them; another takes over once it lapses.
const name = 'LOCALCI_LEADER';
const path = `/orgs/${orgName}/actions/variables/${name}`;
const leaseMs = 6 * 60_000;
const renewMs = 2 * 60_000;

export type Lease = { pc: string; until: number };

// Next bundles this module for the page and for instrumentation, so both share one holder.
const state = ((globalThis as Record<symbol, { holder: string | null } | undefined>)[
  Symbol.for('local-ci.org-leader')
] ??= { holder: null });

/** The other PC that runs the org-wide loops, or null when this PC does or nobody knows yet. */
export function otherLeader(me = hostname()): string | null {
  return state.holder && state.holder !== me ? state.holder : null;
}

export function parseLease(value: unknown): Lease | null {
  try {
    const lease = JSON.parse(String(value)) as Partial<Lease>;
    return typeof lease.pc === 'string' && typeof lease.until === 'number'
      ? { pc: lease.pc, until: lease.until }
      : null;
  } catch {
    return null;
  }
}

/** Takes or renews the lease when it is free, lapsed or this PC's own. True while this PC holds it. */
export async function holdLease(me = hostname(), now = Date.now()): Promise<boolean> {
  let lease: Lease | null = null;
  let exists = true;
  try {
    lease = parseLease((await getJson<{ value: string }>(path)).value);
  } catch (error) {
    if (githubStatus(error) !== 404) throw error;
    exists = false;
  }
  // A low quota holds reads back and may serve an old lease, so another PC's lease isn't taken then.
  if (lease && lease.pc !== me && (lease.until > now || quotaLow(now))) {
    state.holder = lease.pc;
    setPageShare(followerShare);
    return false;
  }
  state.holder = me;
  setPageShare(leaderShare);
  // An unchanged lease answers the other PCs with a free 304, so it is written only near its end.
  if (lease?.pc === me && lease.until - now > renewMs + 30_000) return true;
  const value = JSON.stringify({ pc: me, until: now + leaseMs });
  if (exists) await callGitHub(path, 'PATCH', {}, { name, value });
  else await callGitHub(`/orgs/${orgName}/actions/variables`, 'POST', {}, { name, value, visibility: 'private' });
  return true;
}

const log = (text: string) => console.log(`${new Date().toISOString()} Org loops: ${text}`);

/**
 * Starts the org-wide loops once this PC holds the lease, and renews it every 2 minutes.
 * Without the admin:org scope for the lease, the loops start as before, on every PC.
 */
export function startWhenLeader(start: () => void, me = hostname()): void {
  let started = false;
  const begin = (why: string) => {
    if (started) return;
    started = true;
    log(why);
    start();
  };
  const tick = async () => {
    try {
      if (await holdLease(me)) begin(`${me} holds the lease and runs them.`);
    } catch (error) {
      const status = githubStatus(error);
      // A spent quota answers 403 too; that one waits for the next tick.
      const denied = status === 401 || status === 404 || (status === 403 && !/rate limit/i.test(String(error)));
      if (denied) {
        setPageShare(leaderShare);
        begin(`no lease (${status}), so ${me} runs them too.`);
      } else log(`lease check failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  void tick();
  setInterval(() => void tick(), renewMs).unref();
}
