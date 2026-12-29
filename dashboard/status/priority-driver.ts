import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import type { Driver } from './priority-watch.ts';
import { orgName } from './settings.ts';

// Use the installed workspace worker. Its directory lock is shared with the Apps page.
export async function priorityDriver(): Promise<Driver | undefined> {
  if (process.platform !== 'win32' || orgName !== 'workbench-soft' || process.env.DEMO_STATE) return;
  const root = process.env.WBS_ROOT || resolve(process.cwd(), '../..');
  const load = (file: string) => {
    const url = pathToFileURL(join(root, 'archon', file)).href;
    return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);
  };
  const [{ releaseRun }, { startWorker }] = await Promise.all([load('priority-github.ts'), load('priority-worker.ts')]);
  if (typeof releaseRun !== 'function' || typeof startWorker !== 'function') return;
  return { releaseRun, startWorker };
}
