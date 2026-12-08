import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { RunJob } from './org-types.ts';
import { orgStore } from './org-state.ts';

const saveMs = 5 * 60_000;

type SavedRun = { runId: number; attempt: number; jobs: RunJob[] };

/** The JSON file of the finished runs' jobs. FINISHED_JOBS_FILE in .env.local picks another one. */
export function finishedJobsFile(): string {
  return process.env.FINISHED_JOBS_FILE || join(process.cwd(), 'finished-jobs.json');
}

/**
 * A finished run keeps its jobs, yet each start of the page read them all again: about 400 calls.
 * The built server loads the kept jobs at start and saves them every 5 minutes.
 */
export async function startFinishedJobsFile(file = finishedJobsFile()): Promise<void> {
  await loadFinishedJobs(file);
  setInterval(() => void saveFinishedJobs(file).catch(() => undefined), saveMs).unref();
}

/** A missing or broken file loads nothing, and the page reads the jobs from GitHub as before. */
export async function loadFinishedJobs(file = finishedJobsFile()): Promise<number> {
  let saved: unknown;
  try {
    // The jobs are runtime state, not a build asset.
    saved = JSON.parse(await readFile(/* turbopackIgnore: true */ file, 'utf8'));
  } catch {
    return 0;
  }
  if (!Array.isArray(saved)) return 0;
  const finishedJobs = orgStore().finishedJobs;
  let loaded = 0;
  for (const entry of saved) {
    if (!validEntry(entry) || finishedJobs.has(entry.runId)) continue;
    finishedJobs.set(entry.runId, { attempt: entry.attempt, jobs: Promise.resolve(entry.jobs) });
    loaded++;
  }
  return loaded;
}

// A crash mid write would leave half a file, so the jobs land in a temp file first.
export async function saveFinishedJobs(file = finishedJobsFile()): Promise<void> {
  const entries: SavedRun[] = [];
  for (const [runId, { attempt, jobs }] of orgStore().finishedJobs) {
    const list = await jobs;
    // A failed call gave no jobs, so the next start reads them again.
    if (list.length) entries.push({ runId, attempt, jobs: list });
  }
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  await writeFile(temp, JSON.stringify(entries));
  await rename(temp, file);
}

function validEntry(entry: unknown): entry is SavedRun {
  const run = entry as Partial<SavedRun> | null;
  return (
    typeof run?.runId === 'number' &&
    typeof run.attempt === 'number' &&
    Array.isArray(run.jobs) &&
    run.jobs.length > 0 &&
    run.jobs.every((job) => typeof job?.id === 'number' && typeof job.name === 'string')
  );
}
