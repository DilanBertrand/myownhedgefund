/** Tiny inline SVG line chart. Green if the series ended higher than it started. */
export function Sparkline({ data, width = 80, height = 20, color }: { data: number[]; width?: number; height?: number; color?: string }) {
  const d = data.filter((x) => Number.isFinite(x));
  if (d.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...d), max = Math.max(...d);
  const span = max - min || 1;
  const pts = d.map((v, i) => `${((i / (d.length - 1)) * width).toFixed(1)},${(height - 1 - ((v - min) / span) * (height - 2)).toFixed(1)}`).join(' ');
  const c = color ?? (d[d.length - 1] >= d[0] ? '#10b981' : '#ef4444');
  return (
    <svg width={width} height={height} className="block" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={c} strokeWidth={1.2} strokeLinejoin="round" />
    </svg>
  );
}
