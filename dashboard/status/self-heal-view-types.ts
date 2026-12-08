import type { AiProbe, RecoveryNotice } from './self-heal-notice.ts';

export type HealingPhase = 'preparing' | 'verifying' | 'blocked' | 'merged';
export type HealingRepair = {
  repo: string;
  base: string;
  pr?: number;
  created: number;
  phase: HealingPhase;
  kind?: string;
  reason?: string;
  sourceRun?: number;
  sourceWorkflow?: number;
  mergedAt?: number;
  mergedSha?: string;
};
export type HealingEvent = {
  repo: string;
  sha: string;
  runId: number;
  at: number;
  kind: 'retry' | 'dispatch' | 'attention';
  detail: string;
};
export type Coverage = { repo: string; at: number; checks: string[]; missingDispatch: string[]; unavailable?: boolean };
export type HealingSnapshot = {
  enabled: boolean;
  heartbeat: number | null;
  repairs: HealingRepair[];
  events: HealingEvent[];
  coverage: Coverage[];
  error: string | null;
  notices?: RecoveryNotice[];
  aiProbe?: AiProbe;
  noticesEnabled?: boolean;
  aiEnabled?: boolean;
  /** The other PC that holds the org loops lease and runs self-heal. */
  runsOn?: string | null;
};
