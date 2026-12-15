/** A bar of minutes used against a limit, with the words beside it. */
export function Minutes({ label, used, max, warnAt }: { label: string; used: number; max: number; warnAt: number }) {
  const share = Math.min(1, used / Math.max(1, max));
  return (
    <div
      className={`meter${used >= warnAt ? ' warn' : ''}`}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={used}
    >
      <span style={{ width: `${Math.round(share * 100)}%` }} />
    </div>
  );
}
