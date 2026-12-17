/**
 * SPRD — yield-curve spreads (2s10s, 3m10y, 5s30s) over time, and corporate
 * credit spreads (investment grade and high yield) when FRED is available.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import { useData } from '../../lib/data/useData';
import { getYieldCurves, fred } from '../../lib/data/market';
import { Async, SourceBadge, DataState } from '../../components/data';
import { Summary, LearnNote } from '../../components/learn';
import { Stat } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { isNum } from '../../lib/format';
import { isoDate, daysAgo } from '../../lib/data/util';
import type { SeriesPoint, YieldCurve } from '../../lib/data/types';

const y = (c: YieldCurve, t: string) => c.points.find((p) => p.tenor === t)?.y;

export default function SPRD() {
  const curves = useData('yieldcurves', getYieldCurves, { maxAgeMs: 3_600_000 });
  const credit = useData('credit-spreads', async () => {
    const start = isoDate(daysAgo(3 * 365));
    const [ig, hy] = await Promise.all([fred.series('BAMLC0A0CM', start), fred.series('BAMLH0A0HYM2', start)]);
    return { ig, hy };
  }, { maxAgeMs: 6 * 3_600_000 });
  return (
    <div className="p-2 space-y-2">
      <Async state={curves} what="Treasury yields">{(d) => <Curves curves={d.data} badge={<SourceBadge meta={d.meta} />} />}</Async>
      {credit.data ? <Credit ig={credit.data.ig} hy={credit.data.hy} /> : credit.error ? (
        <div className="border border-line rounded p-2 text-[11px] text-zinc-400 space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-accent">Credit spreads</div>
          <p>Corporate credit spreads (ICE BofA indexes) come from FRED, which needs a free FRED key <b>and</b> a CORS proxy (see Settings and the README).</p>
          <DataState error={credit.error} onRetry={credit.reload} what="credit spreads" />
        </div>
      ) : null}
      <LearnNote title="Spreads">A <b>spread</b> is the difference between two yields. Curve spreads (10-year minus 2-year) measure the curve's slope — negative means inverted. <b>Credit spreads</b> are the extra yield companies pay over the government; they widen when investors fear defaults, so they are a real-time fear gauge for the economy.</LearnNote>
    </div>
  );
}

function Curves({ curves, badge }: { curves: YieldCurve[]; badge: React.ReactNode }) {
  const data = useMemo(() => [...curves].reverse().map((c) => {
    const s = (a: string, b: string) => { const x = y(c, a), z = y(c, b); return isNum(x) && isNum(z) ? Math.round((z - x) * 100) : undefined; };
    return { d: c.date, '2s10s': s('2Y', '10Y'), '3m10y': s('3M', '10Y'), '5s30s': s('5Y', '30Y') };
  }), [curves]);
  const last = data[data.length - 1];
  const inv = data.filter((x) => isNum(x['2s10s']) && x['2s10s'] < 0).length;
  return (
    <>
      <div className="grid grid-cols-3 gap-2 border border-line rounded p-2">
        <Stat label="2s10s" info="spread-2s10s" value={`${last['2s10s'] ?? '—'} bp`} valueClass={(last['2s10s'] ?? 0) < 0 ? 'text-down' : 'text-up'} />
        <Stat label="3m10y" info="spread-3m10y" value={`${last['3m10y'] ?? '—'} bp`} valueClass={(last['3m10y'] ?? 0) < 0 ? 'text-down' : 'text-up'} />
        <Stat label="5s30s" value={`${last['5s30s'] ?? '—'} bp`} />
      </div>
      <Summary lines={[
        `The 10-year yields ${last['2s10s']} bp ${(last['2s10s'] ?? 0) >= 0 ? 'more' : 'less'} than the 2-year — the curve is ${(last['2s10s'] ?? 0) < 0 ? 'inverted' : (last['2s10s'] ?? 0) < 25 ? 'fairly flat' : 'upward sloping'}.`,
        `2s10s was negative on ${inv} of the ${data.length} days shown. The 3m10y spread is the version the Fed's own research watches most closely for recession risk.`,
      ]} />
      <ChartBox title="Curve spreads (basis points)" info="spread-2s10s" height={220} right={badge} name="curve-spreads">
        <ResponsiveContainer>
          <LineChart data={data}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis dataKey="d" {...RC.axis} minTickGap={50} />
            <YAxis {...RC.axis} width={40} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => `${v} bp`} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <ReferenceLine y={0} stroke="#f43f5e" strokeDasharray="3 3" />
            <Line dataKey="2s10s" stroke={RC.colors[0]} dot={false} strokeWidth={1.5} />
            <Line dataKey="3m10y" stroke={RC.colors[1]} dot={false} strokeWidth={1.5} />
            <Line dataKey="5s30s" stroke={RC.colors[2]} dot={false} strokeWidth={1.2} />
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
    </>
  );
}

function Credit({ ig, hy }: { ig: SeriesPoint[]; hy: SeriesPoint[] }) {
  const m = new Map(hy.map((p) => [p.date, p.value]));
  const data = ig.map((p) => ({ d: p.date, 'Investment grade': Math.round(p.value * 100), 'High yield': isNum(m.get(p.date)) ? Math.round(m.get(p.date)! * 100) : undefined }));
  const l = data[data.length - 1];
  return (
    <>
      <Summary lines={[`Investment-grade companies pay ${l['Investment grade']} bp over Treasuries; junk (high-yield) companies pay ${l['High yield']} bp. ${(l['High yield'] ?? 0) > 500 ? 'High-yield spreads above ~500 bp signal real credit stress.' : 'Spreads at these levels signal calm credit markets.'}`]} />
      <ChartBox title="Corporate option-adjusted spreads (bp) — FRED / ICE BofA" info="credit-spread" height={200} name="credit-spreads">
        <ResponsiveContainer>
          <LineChart data={data}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis dataKey="d" {...RC.axis} minTickGap={50} />
            <YAxis {...RC.axis} width={40} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => `${v} bp`} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Line dataKey="Investment grade" stroke={RC.colors[1]} dot={false} />
            <Line dataKey="High yield" stroke={RC.colors[6]} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
    </>
  );
}
