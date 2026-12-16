import type { Recovery, RepairKind } from './repair-kinds.ts';
import { isRepairKind } from './repair-kinds.ts';

/** Deterministic changes may merge before optional branch checks. */
export const mergeAfterPreparation = (kind: RepairKind | 'ai'): boolean => kind !== 'ai';

/** A deterministic follow-up is allowed only on our exact recorded branch, with bounded passes. */
export function followupAllowed(
  repair: { kind?: string; passes?: number; base: string; head?: string },
  currentMain: string,
  currentHead: string,
  kind: Recovery,
): kind is RepairKind {
  return (
    (repair.kind !== 'ai' || ['oxfmt', 'ruff-format', 'markdownlint', 'rustfmt', 'ktlint', 'shfmt'].includes(kind)) &&
    (repair.passes ?? 1) < 3 &&
    repair.base === currentMain &&
    repair.head === currentHead &&
    isRepairKind(kind)
  );
}

export function verificationRetryAllowed(conclusion: string | null, attempt: number, kind: Recovery): boolean {
  return ['failure', 'timed_out', 'startup_failure'].includes(conclusion ?? '') && attempt === 1 && kind === 'retry';
}

/** A whole-run retry preserves its original inputs, and is safe only when no publication could have happened. */
