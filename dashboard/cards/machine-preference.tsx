'use client';

import { useEffect } from 'react';
import { machineCookie, type MachinePick } from '@/status/machine-filter';

/** Prefetched pages do not mount, so only a page the person opens persists its choice. */
export function MachinePreference({ pick }: { pick: MachinePick | null }) {
  useEffect(() => {
    document.cookie = `${machineCookie}=${pick ?? ''}; Path=/; SameSite=Lax; Max-Age=${pick ? 31_536_000 : 0}`;
  }, [pick]);
  return null;
}
