/** Plain gauges: a market-mood bar and a checklist score. No effects. */

/** Horizontal gauge 0..1 (0 = fearful, 1 = greedy). */
export function MoodGauge({ value, label, sub }: { value: number; label: string; sub: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div aria-label={`Market mood: ${label}`}>
      <div className="text-[20px] font-semibold text-white">{label}</div>
      <div className="relative h-2 mt-3 rounded-sm bg-gradient-to-r from-red-500/50 via-zinc-500/40 to-emerald-500/50">
        <div className="absolute -top-1 w-0.5 h-4 bg-white" style={{ left: `calc(${v * 100}% - 1px)` }} />
      </div>
      <div className="flex justify-between text-[10px] text-zinc-500 mt-1"><span>Fear</span><span>Greed</span></div>
      <div className="text-[11px] text-zinc-500 mt-2">{sub}</div>
    </div>
  );
}

/** Circular checklist score, 0..100. */
export function ScoreRing({ score, size = 96, label }: { score: number; size?: number; label: string }) {
  const r = 44, C = 2 * Math.PI * r, pct = Math.max(0, Math.min(100, score));
  const col = pct >= 70 ? '#10b981' : pct >= 45 ? '#7c9cc4' : '#d19a3a';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} stroke="#1e2a36" strokeWidth="6" fill="none" />
        <circle cx="50" cy="50" r={r} stroke={col} strokeWidth="6" fill="none" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} className="ring-draw" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center"><div className="num text-[24px] font-semibold text-white leading-none">{Math.round(pct)}</div><div className="text-[9px] uppercase tracking-widest text-zinc-500 mt-0.5">{label}</div></div>
    </div>
  );
}
