'use server';

import { revalidatePath } from 'next/cache';
import { saveCloudProvider } from './cloud-policy-store.ts';
import type { CloudProvider } from './cloud-policy.ts';
import type { ActionResult } from './run-actions.ts';

export async function applyCloudProvider(provider: CloudProvider, enabled: boolean): Promise<ActionResult> {
  if ((provider !== 'blacksmith' && provider !== 'oracle') || typeof enabled !== 'boolean')
    return { ok: false, error: 'Unknown cloud provider setting.' };
  if (process.env.NODE_ENV !== 'production')
    return { ok: false, error: 'Cloud settings can only be changed on the built server.' };
  try {
    await saveCloudProvider(provider, enabled);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    revalidatePath('/');
  }
}
