/** A small line of one value a day. A day with no value leaves a gap, and the last point gets the accent. */
export function Sparkline({
  points,
  label,
  format,
}: {
  points: { key: string; share: number | null }[];
  label: string;
  format: (value: number) => string;
}) {
  const width = 112;
  const height = 32;
  const pad = 4;
  const max = Math.max(0.05, ...points.map((point) => point.share ?? 0));
  const x = (i: number) => pad + (i / Math.max(1, points.length - 1)) * (width - pad * 2);
  const y = (value: number) => height - pad - (value / max) * (height - pad * 2);
  const path = points
    .map((point, i) =>
      point.share === null ? '' : `${i > 0 && points[i - 1].share !== null ? 'L' : 'M'}${x(i)},${y(point.share)}`,
    )
    .join('');
  const lastIndex = points.findLastIndex((point) => point.share !== null);
  const last = lastIndex >= 0 ? points[lastIndex] : null;
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <path d={path} />
      {last && last.share !== null && <circle cx={x(lastIndex)} cy={y(last.share)} r={3} />}
      {points.map((point, i) => (
        <rect key={point.key} className="hit" x={x(i) - 4} y={0} width={8} height={height}>
          <title>{`${point.key}: ${point.share === null ? 'no run' : format(point.share)}`}</title>
        </rect>
      ))}
    </svg>
  );
}
