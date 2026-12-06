import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Machine } from './types.ts';

/** A Full registration always records Android's SDK path in its saved environment. */
export async function needsLiteProof(machine: Machine): Promise<boolean> {
  let data: string;
  try {
    data = await readFile(join(machine.root, '.env'), 'utf8');
  } catch {
    throw new Error('Existing runner environment is missing or unreadable; do not assume Full.');
  }
  return !/^ANDROID_HOME=/m.test(data);
}
