import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Archon runs one extra listener outside the permanent runner folders.
export async function temporaryRunner() {
  if (process.platform !== 'win32' || process.env.DEMO_STATE) return;
  const base = process.env.RUNNER_WORK_ROOT || join(process.env.SystemDrive ?? 'C:', '/', 'ci');
  try {
    const file = join(base, 'archon-priority', '.runner');
    const { agentName } = JSON.parse(await readFile(/* turbopackIgnore: true */ file, 'utf8'));
    if (typeof agentName === 'string' && /^Archon-[a-f\d]{8}$/i.test(agentName)) return agentName;
    return;
  } catch {
    return;
  }
}
