/** Wrapper that gives any chart a title, a PNG export button and a measured size. */
import { useRef, type ReactNode } from 'react';
import { downloadPng, stamp } from '../lib/export';
import { Info } from './learn';

export function ChartBox({ title, info, children, height = 220, right, name }: { title?: ReactNode; info?: string; children: ReactNode; height?: number | string; right?: ReactNode; name?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className="border border-line rounded bg-panel/60 flex flex-col min-w-0">
      <div className="flex items-center justify-between px-2 py-1 border-b border-line gap-2">
        <div className="text-[10px] uppercase tracking-wider text-accent/90 font-semibold flex items-center gap-1 min-w-0 truncate">{title}{info && <Info id={info} />}</div>
        <div className="flex items-center gap-2 shrink-0" data-no-export="true">
          {right}
          <button className="text-[10px] text-muted hover:text-accent" title="Export chart as PNG" onClick={() => downloadPng(`${name ?? 'chart'}-${stamp()}`, ref.current)}>⭳ PNG</button>
        </div>
      </div>
      <div className="p-1 min-h-0" style={{ height }}>{children}</div>
    </div>
  );
}

/** Shared dark theme for Recharts. */
export const RC = {
  grid: '#1b2530',
  axis: { stroke: '#4b5a6a', fontSize: 10, tick: { fill: '#7d8a99' } },
  tooltip: { contentStyle: { background: '#0e141b', border: '1px solid #3a4756', fontSize: 11, borderRadius: 4 }, labelStyle: { color: '#ffb000' }, itemStyle: { padding: 0 } },
  colors: ['#ffb000', '#22d3ee', '#e879f9', '#a3e635', '#f97316', '#60a5fa', '#f43f5e', '#34d399', '#c084fc', '#facc15'],
};
