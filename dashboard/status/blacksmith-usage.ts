import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getJson } from './org-status.ts';
import { createdSince, jobMinutes, monthOf, type ApiJob, type Ledger } from './blacksmith-accounting.ts';
import { orgName } from './settings.ts';

export { createdSince, jobMinutes, monthOf, type Ledger } from './blacksmith-accounting.ts';

// The server runs in the dashboard folder, beside dashboard.log.
const ledgerPath = join(process.cwd(), 'cloud-usage.json');
// A busy repo finishes over 100 runs a day, and each page of 100 costs a call.
const pagesPerRepo = 5;
function readLedger(month: string): Ledger {
  try {
    const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as Ledger;
    if (ledger.month === month) return ledger;
  } catch {
    // No file yet, or a broken one: the month gets counted again.
  }
  return { month, runs: {} };
}

/** The Blacksmith minutes the org used this month, from every finished run on GitHub. */
export async function blacksmithMinutes(now = new Date()): Promise<number> {
  const ledger = readLedger(monthOf(now));
  const since = createdSince(ledger);
  const repos = await getJson<{ full_name: string; archived: boolean }[]>(`/orgs/${orgName}/repos?per_page=100`);
  // The repos go side by side and the runs of a repo one by one, so the first count of a month takes
  // under a minute without a burst of hundreds of calls.
  const counted = await Promise.allSettled(
    repos.filter((item) => !item.archived).map((repo) => countRepo(repo.full_name, ledger, since)),
  );
  const failed = counted.find((result) => result.status === 'rejected');
  // A count with a failed repo keeps the old start, so the next one reads that repo's runs again.
  if (!failed) ledger.checkedAt = now.toISOString();
  writeFileSync(ledgerPath, JSON.stringify(ledger));
  // A repo that failed would undercount, and the router would keep sending jobs past the budget.
  if (failed) throw failed.reason;
  return Object.values(ledger.runs).reduce((sum, minutes) => sum + minutes, 0);
}

async function countRepo(fullName: string, ledger: Ledger, since: string): Promise<void> {
  for (let page = 1; page <= pagesPerRepo; page++) {
    const { workflow_runs } = await getJson<{ workflow_runs: { id: number }[] }>(
      `/repos/${fullName}/actions/runs?status=completed&created=${encodeURIComponent(`>=${since}`)}&per_page=100&page=${page}`,
    );
    for (const run of workflow_runs.filter((item) => !(item.id in ledger.runs))) {
      const { jobs } = await getJson<{ jobs: ApiJob[] }>(`/repos/${fullName}/actions/runs/${run.id}/jobs?per_page=100`);
      ledger.runs[run.id] = jobs.reduce((sum, job) => sum + jobMinutes(job), 0);
    }
    if (workflow_runs.length < 100) break;
  }
}
