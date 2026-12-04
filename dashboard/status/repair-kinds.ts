/** Pure, conservative recovery decisions. No log text is ever executed as a command. */
export type RepairKind =
  | 'oxfmt'
  | 'ruff-format'
  | 'ruff-lint'
  | 'oxlint'
  | 'markdownlint'
  | 'rustfmt'
  | 'ktlint'
  | 'shfmt';
export type Recovery = RepairKind | 'retry' | 'missing-checks' | 'investigate';
export const isRepairKind = (kind: Recovery): kind is RepairKind =>
  kind !== 'retry' && kind !== 'missing-checks' && kind !== 'investigate';
