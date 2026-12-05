import { quotaLow } from './github-budget.ts';

const cacheTtlMs = 20_000;
// With no tab open only the sweep and the router read, and a minute is soon enough for them.
const idleTtlMs = 60_000;
const lowQuotaTtlMs = 120_000;
const viewerMs = 120_000;

/** How long a status lasts: 20 s while a tab watches, 60 s with none, 2 minutes while the quota runs low. */
export function statusTtl(now: number, viewedAt: number | undefined): number {
  if (quotaLow(now)) return lowQuotaTtlMs;
  return viewedAt !== undefined && now - viewedAt < viewerMs ? cacheTtlMs : idleTtlMs;
}
