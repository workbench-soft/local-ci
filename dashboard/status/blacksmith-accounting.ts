import { blacksmithCpus } from './runner-kind.ts';

/**
 * The Blacksmith minutes of each finished run of the month, kept so a run is read once.
 * checkedAt is when the last full count began, so the next count reads only the runs since.
 */
export type Ledger = { month: string; runs: Record<string, number>; checkedAt?: string };

export type ApiJob = { labels: string[]; started_at: string | null; completed_at: string | null };

// A run created before the last count can finish after it, so each count looks back this far.
const lookBackMs = 12 * 3_600_000;

/**
 * The oldest creation time a count reads. The whole month cost 150 uncached calls a pass,
 * 20,872 runs by 26 November, and drained the 5000 an hour of the token on 2026-11-26.
 */
export function createdSince(ledger: Ledger): string {
  const start = Date.parse(`${ledger.month}-01T00:00:00Z`);
  const last = ledger.checkedAt ? Date.parse(ledger.checkedAt) - lookBackMs : start;
  return new Date(Math.max(start, last)).toISOString().replace(/\.\d+Z$/, 'Z');
}

/**
 * Blacksmith bills each job by the minute, rounded up, at its vCPU count over 2.
 * A Windows job counts its full vCPU count, so 10 minutes on 4 vCPU cost 40.
 */
export function jobMinutes(job: ApiJob): number {
  const cpus = blacksmithCpus(job.labels);
  if (!cpus || !job.started_at || !job.completed_at) return 0;
  const ms = Date.parse(job.completed_at) - Date.parse(job.started_at);
  const windows = job.labels.some((label) => label.toLowerCase().includes('windows'));
  return Math.max(Math.ceil(ms / 60_000), 1) * (windows ? cpus : cpus / 2);
}

export const monthOf = (now: Date) => now.toISOString().slice(0, 7);

