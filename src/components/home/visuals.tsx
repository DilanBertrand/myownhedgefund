/** Small visual building blocks for the Home dashboard. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';

/** Smoothly counts a number up/down when it changes. */
export function useCountUp(target: number, ms = 800): number {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now(), a = from.current;
    if (!Number.isFinite(target) || a === target || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(target); from.current = target; return; }
    let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - start) / ms), e = 1 - (1 - k) ** 3; setV(a + (target - a) * e); if (k < 1) raf = requestAnimationFrame(tick); else from.current = target; };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Responsive area chart with gradient fill, min/max markers and a pulsing last point. */
export function AreaChart({ data, height = 180, color }: { data: number[]; height?: number; color?: string }) {
  const id = useId().replace(/:/g, '');
  const d = data.filter(Number.isFinite);
  if (d.length < 2) return <div style={{ height }} className="skeleton opacity-30 rounded-lg" />;
  const W = 600, H = height, pad = 6;
  const min = Math.min(...d), max = Math.max(...d), span = max - min || 1;
  const up = d[d.length - 1] >= d[0];
  const c = color ?? (up ? '#10b981' : '#ef4444');
  const x = (i: number) => (i / (d.length - 1)) * W;
  const y = (v: number) => H - pad - ((v - min) / span) * (H - pad * 2);
  const line = d.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lx = x(d.length - 1), ly = y(d[d.length - 1]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full block" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity=".38" /><stop offset="100%" stopColor={c} stopOpacity="0" /></linearGradient>
        <filter id={`b${id}`}><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      {[0.25, 0.5, 0.75].map((t) => <line key={t} x1="0" x2={W} y1={H * t} y2={H * t} stroke="rgba(255,255,255,.05)" strokeDasharray="3 5" />)}
      <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#g${id})`} />
      <path d={line} fill="none" stroke={c} strokeWidth="6" opacity=".35" filter={`url(#b${id})`} vectorEffect="non-scaling-stroke" />
      <path d={line} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lx} cy={ly} r="4" fill={c} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Sparkline with soft gradient underneath, for the market tiles. */
export function MiniArea({ data, width = 110, height = 34 }: { data: number[]; width?: number; height?: number }) {
  const id = useId().replace(/:/g, '');
  const d = data.filter(Number.isFinite);
  if (d.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...d), max = Math.max(...d), span = max - min || 1;
  const c = d[d.length - 1] >= d[0] ? '#10b981' : '#ef4444';
  const pts = d.map((v, i) => [(i / (d.length - 1)) * width, height - 2 - ((v - min) / span) * (height - 4)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} className="block" aria-hidden="true">
      <defs><linearGradient id={`m${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity=".3" /><stop offset="100%" stopColor={c} stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L${width},${height} L0,${height} Z`} fill={`url(#m${id})`} />
      <path d={line} fill="none" stroke={c} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function Glass({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return <section className={clsx('glass spot rise', className)} style={{ animationDelay: `${delay}ms` }}>{children}</section>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="flex items-center mb-2"><h2 className="text-[11px] uppercase tracking-[0.18em] text-zinc-400 font-semibold">{children}</h2><div className="ml-auto">{right}</div></div>;
}

/** A thin horizontal meter, e.g. where a number sits between "low" and "high". */
export function Meter({ value, tone = 'ok' }: { value: number; tone?: 'good' | 'ok' | 'warn' | 'na' }) {
  const col = { good: '#10b981', ok: '#38bdf8', warn: '#f59e0b', na: '#52525b' }[tone];
  return <div className="h-1.5 rounded-full bg-white/5 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.max(4, Math.min(100, value * 100))}%`, background: `linear-gradient(90deg, ${col}55, ${col})`, boxShadow: `0 0 10px ${col}88` }} /></div>;
}
