'use server';
import { headers } from 'next/headers';
import { isLocalHost } from './local-host.ts';
import { fetchOrgStatus } from './org-status.ts';
import { priorityDriver } from './priority-driver.ts';
import { priorityTarget, validTarget } from './priority-target.ts';
import { priorityStore } from './priority-store.ts';

export async function changePriority(repo: string, id: number, withdraw: boolean) {
  try {
    const h = await headers();
    const host = h.get('host');
    if (
      !isLocalHost(host) ||
      h.get('origin') !== 'http://' + host ||
      !validTarget(repo, id) ||
      typeof withdraw !== 'boolean'
    )
      return 'unsupported';
    const store = priorityStore();
    if (withdraw) return store.withdraw(repo, id);
    const status = await fetchOrgStatus();
    if (!status.ok) return 'workerError';
    const run = status.runs.find((r) => r.repo === repo && r.id === id);
    const target = run && priorityTarget(run);
    if (!target) return 'staleRun';
    const driver = await priorityDriver();
    if (!driver) return 'unsupported';
    return await store.select(target, driver);
  } catch {
    return 'workerError';
  }
}
