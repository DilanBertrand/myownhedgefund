/** Eye-candy: animated market-wave canvas, mood gauge, score ring. All purely visual. */
import { useEffect, useRef } from 'react';

/** Soft glowing price-like lines drifting across the page background. */
export function MarketWaves() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let w = 0, h = 0, raf = 0, last = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const resize = () => { w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); window.addEventListener('resize', resize);
    // each line is a smooth random-walk built from a few sine waves
    const lines = [
      { c: '255,176,0', y: .30, a: 46, f: [.004, .011, .023], p: [0, 2, 4], s: .00045 },
      { c: '34,211,238', y: .52, a: 38, f: [.005, .013, .019], p: [1, 3, 5], s: .00035 },
      { c: '232,121,249', y: .74, a: 34, f: [.003, .009, .021], p: [2, 4, 1], s: .0004 },
    ];
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden || t - last < 33) return; // ~30fps, pause in background tabs
      last = t; ctx.clearRect(0, 0, w, h);
      for (const L of lines) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const y = L.y * h + L.f.reduce((s, f, i) => s + Math.sin(x * f + L.p[i] + t * L.s * (i + 1) * 6) * (L.a / (i + 1)), 0);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${L.c},.35)`; ctx.lineWidth = 1.4; ctx.shadowColor = `rgba(${L.c},.9)`; ctx.shadowBlur = 14; ctx.stroke();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none opacity-60" aria-hidden="true" />;
}

/** Semicircle gauge 0..1 (0 = red / fearful, 1 = green / greedy). */
export function MoodGauge({ value, label, sub }: { value: number; label: string; sub: string }) {
  const v = Math.max(0, Math.min(1, value));
  const angle = -90 + v * 180;
  const arc = (a0: number, a1: number, r: number) => {
    const p = (a: number) => [100 + r * Math.cos((Math.PI * a) / 180), 100 - r * Math.sin((Math.PI * a) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
  };
  const segs = [['#ef4444', 180, 144], ['#f97316', 144, 108], ['#facc15', 108, 72], ['#a3e635', 72, 36], ['#10b981', 36, 0]] as const;
  return (
    <div className="text-center">
      <svg viewBox="0 0 200 118" className="w-full max-w-[250px] mx-auto" aria-label={`Market mood: ${label}`}>
        <defs><filter id="gl"><feGaussianBlur stdDeviation="3" /></filter></defs>
        {segs.map(([c, a0, a1]) => <path key={c} d={arc(a0, a1, 80)} stroke={c} strokeWidth="12" fill="none" opacity=".25" filter="url(#gl)" />)}
        {segs.map(([c, a0, a1]) => <path key={c + 'x'} d={arc(a0 - 1.5, a1 + 1.5, 80)} stroke={c} strokeWidth="10" fill="none" strokeLinecap="round" />)}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: '100px 100px', transition: 'transform 1.2s cubic-bezier(.2,.9,.2,1)' }}>
          <path d="M100,100 L100,34" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <circle cx="100" cy="100" r="7" fill="#0b0f14" stroke="#fff" strokeWidth="3" />
        </g>
        <text x="20" y="116" fontSize="9" fill="#7d8a99" textAnchor="middle">Fear</text><text x="180" y="116" fontSize="9" fill="#7d8a99" textAnchor="middle">Greed</text>
      </svg>
      <div className="text-[18px] font-bold text-white -mt-1">{label}</div>
      <div className="text-[11px] text-zinc-500">{sub}</div>
    </div>
  );
}

/** Glowing circular score, 0..100. */
export function ScoreRing({ score, size = 112, label }: { score: number; size?: number; label: string }) {
  const r = 44, C = 2 * Math.PI * r, pct = Math.max(0, Math.min(100, score));
  const col = pct >= 70 ? '#10b981' : pct >= 45 ? '#38bdf8' : '#f59e0b';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} stroke="rgba(255,255,255,.07)" strokeWidth="8" fill="none" />
        <circle cx="50" cy="50" r={r} stroke={col} strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} className="ring-draw" style={{ filter: `drop-shadow(0 0 6px ${col})` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center"><div className="num text-[28px] font-bold text-white leading-none">{Math.round(pct)}</div><div className="text-[9px] uppercase tracking-widest text-zinc-400 mt-0.5">{label}</div></div>
    </div>
  );
}
