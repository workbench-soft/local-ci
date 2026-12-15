import type { Routes } from './cloud-route.ts';
import { tickCloudRouter } from './cloud-router-tick.ts';

/** What the Cloud card shows: the routes the variables hold now and why. */
export type RouterState = {
  at: number | null;
  routes: Routes | null;
  used: number | null;
  budget: number;
  /** Minutes of finished jobs this month, Windows x2 and macOS x10, null until the billing API answers. */
  githubUsed: number | null;
  /** The minutes so far of the jobs running on GitHub runners now. */
  githubRunning: number;
  githubFree: number;
  /** The free minutes less the margin. Past it, jobs build on this PC. */
  githubStop: number;
  oracleOnline: boolean;
  blacksmithInstalled: boolean;
  blacksmithDownUntil: number;
  error: string | null;
};

const tickMs = 60_000;
const budget = Math.max(0, Math.min(2700, Number(process.env.BLACKSMITH_BUDGET ?? 2700) || 0));
// GitHub Free gives 2000 minutes a month, and its billing API lags by hours.
// The margin lets a few 30 minute Gradle builds that start under the stop finish before GitHub cancels them.
const githubFree = Number(process.env.GITHUB_FREE) || 2000;
const githubStop = githubFree - (Number(process.env.GITHUB_MARGIN) || 300);

// Next bundles this module for the page and for the sweep, so both share one state on globalThis.
export type RouterStore = {
  state: RouterState;
  started: boolean;
  usageAt: number;
  githubAt: number;
  appsAt: number;
  rerun: Map<number, string>;
  restarted: Set<number>;
  /** The routes every private repo holds, and when the last full pass ran. */
  applied: string;
  appliedAt: number;
};
const store: RouterStore = ((globalThis as Record<symbol, RouterStore | undefined>)[
  Symbol.for('local-ci.cloud-router')
] ??= {
  state: {
    at: null,
    routes: null,
    used: null,
    budget,
    githubUsed: null,
    githubRunning: 0,
    githubFree,
    githubStop,
    oracleOnline: false,
    blacksmithInstalled: false,
    blacksmithDownUntil: 0,
    error: null,
  },
  started: false,
  usageAt: 0,
  githubAt: 0,
  appsAt: 0,
  rerun: new Map(),
  restarted: new Set(),
  applied: '',
  appliedAt: 0,
});

export const routerState = (): RouterState => store.state;

/** Each minute points CI_RUNNER, CI_HEAVY_RUNNER and CI_WINDOWS_RUNNER at the free runner that fits. CLOUD_ROUTER=off stops it. */
export function startCloudRouter(): void {
  if (store.started || process.env.CLOUD_ROUTER === 'off') return;
  store.started = true;
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      store.state.error = await tickCloudRouter(store, Date.now());
    } catch (error) {
      store.state.error = error instanceof Error ? error.message : String(error);
      console.error(`${new Date().toISOString()} Cloud router: ${store.state.error}`);
    } finally {
      busy = false;
    }
  };
  void run();
  setInterval(run, tickMs).unref();
}
