import { readFile, stat } from 'node:fs/promises';
import type { CancelEntry } from './cancel-log.ts';

// The page reads the log on each render and the sweep every 10 s, so an unchanged file is parsed once.
let parsed: { file: string; size: number; mtimeMs: number; cancels: Map<number, CancelEntry> } | null = null;

/**
 * The latest reason of each cancelled run, by run id. A missing file gives an empty map.
 * Callers share the map until the file changes, so they only read it.
 */
export async function readCancelsFile(file: string): Promise<Map<number, CancelEntry>> {
  let text: string;
  let size: number;
  let mtimeMs: number;
  try {
    ({ size, mtimeMs } = await stat(/*turbopackIgnore: true*/ file));
    if (parsed && parsed.file === file && parsed.size === size && parsed.mtimeMs === mtimeMs) return parsed.cancels;
    text = await readFile(/*turbopackIgnore: true*/ file, 'utf8');
  } catch {
    return new Map();
  }
  const cancels = new Map<number, CancelEntry>();
  for (const line of text.split('\n')) {
    if (!line) continue;
    try {
      const entry = JSON.parse(line) as CancelEntry;
      if (
        typeof entry.runId === 'number' &&
        typeof entry.words === 'string' &&
        cancels.get(entry.runId)?.outcome !== 'accepted'
      )
        cancels.set(entry.runId, entry);
    } catch {
      // A line cut short by a crash goes, the rest still read.
    }
  }
  parsed = { file, size, mtimeMs, cancels };
  return cancels;
}
