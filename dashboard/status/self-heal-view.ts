import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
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
};

export const healingStatePath = () => process.env.CI_HEAL_STATE_FILE || join(process.cwd(), 'self-heal-state.json');

/** Read the same durable ledger as the controller. Reading never starts a recovery or a GitHub request. */
export async function readHealingSnapshot(file = healingStatePath()): Promise<HealingSnapshot> {
  const empty: HealingSnapshot = {
    enabled: process.env.CI_SELF_HEAL !== 'off',
    heartbeat: null,
    repairs: [],
    events: [],
    coverage: [],
    error: null,
    notices: [],
    noticesEnabled: process.env.CI_HEAL_NOTICES !== 'off',
    aiEnabled: process.env.CI_HEAL_AI !== 'off',
  };
  try {
    // The recovery ledger is runtime state, not a build asset.
    const data = JSON.parse(await readFile(/* turbopackIgnore: true */ file, 'utf8')) as Partial<HealingSnapshot>;
    if (!Array.isArray(data.repairs)) throw new Error('Invalid recovery ledger');
    return {
      ...empty,
      heartbeat: typeof data.heartbeat === 'number' ? data.heartbeat : null,
      repairs: data.repairs,
      events: Array.isArray(data.events) ? data.events : [],
      coverage: Array.isArray(data.coverage) ? data.coverage : [],
      notices: Array.isArray(data.notices) ? data.notices : [],
      aiProbe: data.aiProbe,
    };
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? empty
      : { ...empty, error: 'The recovery ledger could not be read.' };
  }
}

export function activeHealing(snapshot: HealingSnapshot, now: number): HealingRepair[] {
  if (!snapshot.enabled || snapshot.heartbeat === null || now - snapshot.heartbeat > 20 * 60_000) return [];
  return snapshot.repairs.filter(
    (repair) => (repair.phase === 'preparing' || repair.phase === 'verifying') && now - repair.created < 12 * 3600_000,
  );
}

/** Keep only the newest event per run and kind, and bound the public-facing activity history. */
export function rememberHealingEvent(events: HealingEvent[], event: HealingEvent): HealingEvent[] {
  return [
    event,
    ...events.filter((old) => old.repo !== event.repo || old.runId !== event.runId || old.kind !== event.kind),
  ].slice(0, 200);
}

export function coverageOf(repo: string, at: number, workflows: { name: string; dispatch: boolean }[]): Coverage {
  return {
    repo,
    at,
    checks: workflows.map((workflow) => workflow.name).sort(),
    missingDispatch: workflows
      .filter((workflow) => !workflow.dispatch)
      .map((workflow) => workflow.name)
      .sort(),
  };
}

/** A current active repair suppresses its original failure, not unrelated failures. */
export function recoveryOwnsRun(
  snapshot: HealingSnapshot,
  run: { id: number; repo: string; headSha?: string; branch: string },
  now: number,
): boolean {
  return (
    run.branch === 'main' &&
    activeHealing(snapshot, now).some(
      (repair) => repair.repo === run.repo && repair.base === run.headSha && repair.sourceRun === run.id,
    )
  );
}
