/**
 * The GitHub calls the page pays for, and the quota GitHub reports on each answer.
 * Agents use the same gh token, so the page slows down and pauses its background reads when the quota runs low.
 */
type Quota = { limit: number; remaining: number; resetMs: number };
// The calls the page paid in the quota hour that ends at resetMs.
export type Hour = { resetMs: number; paid: number };
type Extra = { hour?: Hour; share?: number };
export type Store = { quota: Quota | null; paid: Map<string, number>; since: number; logging: boolean } & Extra;

// Next bundles this module for the page and for instrumentation, so both share one store.
const store: Store = ((globalThis as Record<symbol, Store | undefined>)[Symbol.for('local-ci.github-budget')] ??= {
  quota: null,
  paid: new Map(),
  since: Date.now(),
  logging: false,
});

// Below this share of the hour's calls, the page leaves the rest to the agents until the reset.
// At 30% the page alone ran the quota out on 2026-12-08, so half stays for the agents.
const lowShare = 0.5;
// All pages together keep to 10% of the hour, spread over it: 8% on the PC with the org loops,
// 2% on each other one. The first eighth of the share is there at once for the first load.
export const leaderShare = 0.08;
export const followerShare = 0.02;
const hourMs = 60 * 60_000;
const logMs = 10 * 60_000;

/** The path with its query and ids taken out, so the counter groups calls by what they read. */
export function kindOf(path: string): string {
  return path
    .replace(/\?.*/, '')
    .replace(/^\/repos\/[^/]+\/[^/]+/, '/repos/R')
    .replace(/\/\d+(?=\/|$)/g, '/N');
}

/**
 * Counts a call unless it cost no quota: a 304, or a refusal once the quota is spent.
 * Keeps the quota GitHub reported.
 */
export function noteAnswer(path: string, response: Pick<Response, 'status' | 'headers'>): void {
  const limit = Number(response.headers.get('x-ratelimit-limit'));
  const remaining = Number(response.headers.get('x-ratelimit-remaining'));
  const reset = Number(response.headers.get('x-ratelimit-reset'));
  const refused =
    (response.status === 403 || response.status === 429) && response.headers.get('x-ratelimit-remaining') === '0';
  const paid = response.status !== 304 && !refused;
  if (paid) store.paid.set(kindOf(path), (store.paid.get(kindOf(path)) ?? 0) + 1);
  if (limit > 0 && Number.isFinite(remaining) && reset > 0) store.quota = { limit, remaining, resetMs: reset * 1000 };
  const resetMs = store.quota?.resetMs ?? 0;
  if (store.hour?.resetMs !== resetMs) store.hour = { resetMs, paid: 0 };
  if (paid) store.hour.paid++;
}

/** The budget store, for the file that keeps the hour spend across a restart. */
export const budgetStore = (): Store => store;
export const setPageShare = (share: number): void => void (store.share = share);

/** True while less than the share of the hour's calls, half by default, is left and the reset hasn't come. */
export function quotaLow(now = Date.now(), share = lowShare): boolean {
  const quota = store.quota;
  return !!quota && now < quota.resetMs && quota.remaining < quota.limit * share;
}

/**
 * True while one more paid read would take the page past its share of the hour so far, or the quota is low.
 * GitHub then gets no read: the page shows its last answer, and the agents keep the rest of the hour.
 */
export function pageOverBudget(now = Date.now()): boolean {
  const quota = store.quota;
  const hour = store.hour;
  if (!quota || !hour || now >= hour.resetMs) return false;
  const elapsed = Math.min(1, Math.max(0, 1 - (hour.resetMs - now) / hourMs));
  return hour.paid >= quota.limit * (store.share ?? followerShare) * Math.max(elapsed, 1 / 8) || quotaLow(now);
}

/** One line on the calls paid since the last line, most first, then starts a new count. */
export function budgetLine(now = Date.now()): string {
  const total = [...store.paid.values()].reduce((sum, count) => sum + count, 0);
  const kinds = [...store.paid]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([kind, count]) => `${count} ${kind}`)
    .join(', ');
  const minutes = Math.max(1, Math.round((now - store.since) / 60_000));
  const quota = store.quota ? `, ${store.quota.remaining} of ${store.quota.limit} left` : '';
  store.paid = new Map();
  store.since = now;
  return `GitHub calls paid in ${minutes} min: ${total}${quota}${kinds ? `. ${kinds}` : ''}`;
}

/** The built server writes the line to dashboard.log every 10 minutes. */
export function startBudgetLog(): void {
  if (store.logging) return;
  store.logging = true;
  setInterval(() => console.log(`${new Date().toISOString()} ${budgetLine()}`), logMs).unref();
}
