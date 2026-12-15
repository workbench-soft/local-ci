import { callGitHub, getJson, githubStatus } from './github-api.ts';
import {
  type CloudPolicy,
  type CloudProvider,
  defaultCloudPolicy,
  parseCloudPolicy,
  pausedCloudPolicy,
  withProvider,
} from './cloud-policy.ts';
import { orgName } from './settings.ts';

const name = 'LOCALCI_CLOUD_PROVIDERS';
const parent = `/orgs/${orgName}/actions/variables`;
const path = `${parent}/${name}`;
const ttl = 60_000;

export type PolicySnapshot = { policy: CloudPolicy; error: string | null; exists: boolean };
type Cache = { at: number; snapshot: PolicySnapshot | null };
const cache = ((globalThis as Record<symbol, Cache | undefined>)[Symbol.for('local-ci.cloud-policy')] ??= {
  at: 0,
  snapshot: null,
});

export async function readCloudPolicy(fresh = false): Promise<PolicySnapshot> {
  if (!fresh && cache.snapshot && Date.now() - cache.at < ttl) return cache.snapshot;
  const snapshot = await loadPolicy();
  cache.snapshot = snapshot;
  cache.at = Date.now();
  return snapshot;
}

async function loadPolicy(): Promise<PolicySnapshot> {
  try {
    const { value } = await getJson<{ value: unknown }>(path, undefined, true);
    const policy = parseCloudPolicy(value);
    if (!policy) throw new Error('Invalid cloud provider policy. Both providers are paused.');
    return { policy, exists: true, error: null };
  } catch (error) {
    if (githubStatus(error) === 404) return { policy: defaultCloudPolicy, exists: false, error: null };
    return {
      policy: pausedCloudPolicy,
      exists: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function saveCloudProvider(provider: CloudProvider, enabled: boolean): Promise<CloudPolicy> {
  const current = await readCloudPolicy(true);
  if (current.error) throw new Error(current.error);
  const policy = withProvider(current.policy, provider, enabled);
  const value = JSON.stringify(policy);
  if (current.exists) await callGitHub(path, 'PATCH', {}, { name, value });
  else await callGitHub(parent, 'POST', {}, { name, value, visibility: 'private' });
  cache.snapshot = null;
  const saved = await readCloudPolicy(true);
  if (saved.error || !saved.exists || saved.policy[provider] !== enabled)
    throw new Error(saved.error ?? 'Could not confirm the saved cloud provider setting.');
  return saved.policy;
}
