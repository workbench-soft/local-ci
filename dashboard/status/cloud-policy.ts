/** Organization-wide routing preferences, independent of runner availability. */
export type CloudProvider = 'blacksmith' | 'oracle';
export type CloudPolicy = Readonly<Record<CloudProvider, boolean>>;

export const defaultCloudPolicy: CloudPolicy = { blacksmith: false, oracle: true };
export const pausedCloudPolicy: CloudPolicy = { blacksmith: false, oracle: false };

export function parseCloudPolicy(value: unknown): CloudPolicy | null {
  if (typeof value !== 'string') return null;
  try {
    const policy: unknown = JSON.parse(value);
    if (
      !policy ||
      typeof policy !== 'object' ||
      !('blacksmith' in policy) ||
      !('oracle' in policy) ||
      typeof policy.blacksmith !== 'boolean' ||
      typeof policy.oracle !== 'boolean'
    )
      return null;
    return { blacksmith: policy.blacksmith, oracle: policy.oracle };
  } catch {
    return null;
  }
}

export function withProvider(policy: CloudPolicy, provider: CloudProvider, enabled: boolean): CloudPolicy {
  return { ...policy, [provider]: enabled };
}
