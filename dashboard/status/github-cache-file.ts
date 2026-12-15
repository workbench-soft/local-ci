import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { budgetStore, type Hour } from './github-budget.ts';
import { orgStore } from './org-state.ts';

const saveMs = 2 * 60_000;
// The newest answers go first, up to this many characters, so a run of huge answers can't bloat the file.
const savedMax = 40_000_000;

type Answer = [key: string, etag: string, body: string];
type Saved = { hour?: Hour; answers: Answer[] };

/** The JSON file of the ETag answers. GITHUB_CACHE_FILE in .env.local picks another one. */
export function githubCacheFile(): string {
  return process.env.GITHUB_CACHE_FILE || join(process.cwd(), 'github-cache.json');
}

/**
 * The ETag answers lived in memory, so each start of the page paid for every runs list again:
 * 804 calls in the 10 minutes after the 10:39 restart on 2026-12-09. The built server loads them
 * at start and saves them every 2 minutes, with the page's spend of the quota hour.
 */
export async function startGitHubCacheFile(file = githubCacheFile()): Promise<void> {
  await loadGitHubCache(file);
  setInterval(() => void saveGitHubCache(file).catch(() => undefined), saveMs).unref();
}

/** A missing or broken file loads nothing, and the first reads are paid as before. */
export async function loadGitHubCache(file = githubCacheFile(), now = Date.now()): Promise<number> {
  let saved: Partial<Saved> | null;
  try {
    // The answers are runtime state, not a build asset.
    saved = JSON.parse(await readFile(/* turbopackIgnore: true */ file, 'utf8')) as Partial<Saved> | null;
  } catch {
    return 0;
  }
  restorePageHour(saved?.hour, now);
  const answers = Array.isArray(saved?.answers) ? saved.answers : [];
  const etagged = orgStore().etagged;
  let loaded = 0;
  // Saved newest first, so they go in oldest first and the cache keeps its eviction order.
  for (const entry of [...answers].reverse()) {
    if (!validAnswer(entry) || etagged.has(entry[0])) continue;
    etagged.set(entry[0], { etag: entry[1], body: entry[2] });
    loaded++;
  }
  return loaded;
}

// Saves in one process run one after another, because overlapping renames onto the same file can fail (EPERM on Windows).
let saving: Promise<unknown> = Promise.resolve();
export function saveGitHubCache(file = githubCacheFile()): Promise<number> {
  const run = saving.then(() => writeGitHubCache(file));
  saving = run.catch(() => undefined);
  return run;
}

// A crash mid write would leave half a file, so the answers land in a temp file first.
async function writeGitHubCache(file: string): Promise<number> {
  const answers: Answer[] = [];
  let size = 0;
  for (const [key, { etag, body }] of [...orgStore().etagged].reverse()) {
    size += body.length;
    if (size > savedMax) break;
    answers.push([key, etag, body]);
  }
  const saved: Saved = { hour: budgetStore().hour, answers };
  await mkdir(dirname(file), { recursive: true });
  // Each writer owns its temp file, even when an earlier save is still running.
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, JSON.stringify(saved));
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
  return answers.length;
}

/** The page spend of a quota hour that hasn't reset comes back, so the cap still holds after a restart. */
export function restorePageHour(hour: Partial<Hour> | undefined, now = Date.now()): void {
  const store = budgetStore();
  const { resetMs, paid } = hour ?? {};
  if (typeof resetMs !== 'number' || typeof paid !== 'number') return;
  if (resetMs > Math.max(now, store.hour?.resetMs ?? 0)) store.hour = { resetMs, paid };
}

function validAnswer(entry: unknown): entry is Answer {
  return Array.isArray(entry) && entry.length === 3 && entry.every((part) => typeof part === 'string');
}
