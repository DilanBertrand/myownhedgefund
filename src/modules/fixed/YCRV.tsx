/**
 * YCRV — US Treasury yield curve today vs 1 month and 1 year ago, with a
 * history slider, shape explanation and changes in basis points.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { getYieldCurves } from '../../lib/data/market';
import { curveShape } from '../../lib/quant/bonds';
import { Async, SourceBadge } from '../../components/data';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Section, Badge } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { isNum, signClass } from '../../lib/format';
import type { YieldCurve } from '../../lib/data/types';

/** Find the curve on (or just before) a target date. Curves are newest-first. */
function nearest(curves: YieldCurve[], daysBack: number, from: string): YieldCurve | undefined {
  const target = new Date(Date.parse(from) - daysBack * 864e5).toISOString().slice(0, 10);
  return curves.find((c) => c.date <= target);
}
const y = (c: YieldCurve | undefined, tenor: string) => c?.points.find((p) => p.tenor === tenor)?.y;
const bp = (a?: number, b?: number) => (isNum(a) && isNum(b) ? Math.round((a - b) * 100) : undefined);

export default function YCRV() {
  const st = useData('yieldcurves', getYieldCurves, { maxAgeMs: 3_600_000 });
  return <div className="p-2 space-y-2"><Async state={st} what="Treasury yield curve">{(d) => <Curve curves={d.data} badge={<SourceBadge meta={d.meta} />} demo={!!d.meta.demo} />}</Async></div>;
}

function Curve({ curves, badge, demo }: { curves: YieldCurve[]; badge: React.ReactNode; demo: boolean }) {
  const [idx, setIdx] = useParam<number>('idx', 0);
  const i = Math.min(idx, curves.length - 1);
  const cur = curves[i];
  const m1 = nearest(curves, 30, cur.date), y1 = nearest(curves, 365, cur.date);
  const tenors = cur.points.map((p) => p.tenor);
  const data = cur.points.map((p) => ({ tenor: p.tenor, [cur.date]: p.y, ...(m1 ? { [`${m1.date} (1M ago)`]: y(m1, p.tenor) } : {}), ...(y1 ? { [`${y1.date} (1Y ago)`]: y(y1, p.tenor) } : {}) }));
  const shape = curveShape(y(cur, '3M'), y(cur, '2Y') ?? NaN, y(cur, '10Y') ?? NaN);
  const hist = useMemo(() => [...curves].reverse().map((c) => ({ d: c.date, '2Y': y(c, '2Y'), '10Y': y(c, '10Y'), '3M': y(c, '3M'), '30Y': y(c, '30Y') })), [curves]);
  const d10m = bp(y(cur, '10Y'), y(m1, '10Y')), d2m = bp(y(cur, '2Y'), y(m1, '2Y'));
  const move = isNum(d10m) && isNum(d2m) ? (d2m < d10m ? (d10m > 0 ? 'bear steepening (long yields rising faster)' : 'bull steepening (short yields falling faster)') : d10m < 0 ? 'bull flattening (long yields falling faster)' : 'bear flattening (short yields rising faster)') : undefined;

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[13px] text-white font-semibold">US Treasury par yield curve</span>
        <Badge tone={shape.shape === 'inverted' ? 'warn' : 'info'}>{shape.shape}</Badge>
        <span className="ml-auto">{badge}</span>
      </div>
      <Summary lines={[
        `On ${cur.date} the 2-year yields ${y(cur, '2Y')?.toFixed(2)}% and the 10-year ${y(cur, '10Y')?.toFixed(2)}%: the 2s10s spread is ${Math.round(shape.spread2s10s * 100)} bp.`,
        shape.text,
        move ? `Over the last month the curve moved by ${move}: 2Y ${d2m! >= 0 ? '+' : ''}${d2m} bp, 10Y ${d10m! >= 0 ? '+' : ''}${d10m} bp.` : '',
        demo ? 'These are DEMO yields — the Treasury feed could not be reached (see the source badge for why).' : '',
      ]} />
      <ChartBox title="Yield (%) by maturity" info="yield-curve" height={230} name="yield-curve" right={
        curves.length > 1 ? <label className="flex items-center gap-1 text-[10px] text-muted">History <input type="range" min={0} max={curves.length - 1} value={curves.length - 1 - i} onChange={(e) => setIdx(curves.length - 1 - +e.target.value)} /> <span className="num">{cur.date}</span></label> : undefined}>
        <ResponsiveContainer>
          <LineChart data={data}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis dataKey="tenor" {...RC.axis} />
            <YAxis {...RC.axis} unit="%" width={44} domain={['auto', 'auto']} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(2)}%`} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Line dataKey={cur.date} stroke={RC.colors[0]} strokeWidth={2.5} dot={{ r: 2 }} />
            {m1 && <Line dataKey={`${m1.date} (1M ago)`} stroke={RC.colors[1]} strokeWidth={1.5} dot={false} strokeDasharray="4 3" />}
            {y1 && <Line dataKey={`${y1.date} (1Y ago)`} stroke={RC.colors[2]} strokeWidth={1.5} dot={false} strokeDasharray="2 3" />}
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
      <Section title="Yields and changes" info="basis-point">
        <DataTable csvName="yield-curve" rows={tenors} rowKey={(t) => t} columns={[
          { key: 't', label: 'Maturity', align: 'left', value: (t) => t },
          { key: 'y', label: 'Yield %', value: (t) => y(cur, t), render: (t) => <span className="num text-zinc-100">{y(cur, t)?.toFixed(3)}</span> },
          { key: 'm', label: '1M Δ bp', value: (t) => bp(y(cur, t), y(m1, t)), render: (t) => { const v = bp(y(cur, t), y(m1, t)); return <span className={`num ${signClass(v)}`}>{isNum(v) ? (v > 0 ? '+' : '') + v : '—'}</span>; } },
          { key: 'yy', label: '1Y Δ bp', value: (t) => bp(y(cur, t), y(y1, t)), render: (t) => { const v = bp(y(cur, t), y(y1, t)); return <span className={`num ${signClass(v)}`}>{isNum(v) ? (v > 0 ? '+' : '') + v : '—'}</span>; } },
        ]} />
      </Section>
      {hist.length > 20 && (
        <ChartBox title="History: 3M, 2Y, 10Y and 30Y yields" info="treasury" height={200} name="yield-history">
          <ResponsiveContainer>
            <LineChart data={hist}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="d" {...RC.axis} minTickGap={50} />
              <YAxis {...RC.axis} unit="%" width={40} domain={['auto', 'auto']} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(2)}%`} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Line dataKey="3M" stroke={RC.colors[3]} dot={false} strokeWidth={1.2} />
              <Line dataKey="2Y" stroke={RC.colors[1]} dot={false} strokeWidth={1.5} />
              <Line dataKey="10Y" stroke={RC.colors[0]} dot={false} strokeWidth={1.5} />
              <Line dataKey="30Y" stroke={RC.colors[2]} dot={false} strokeWidth={1.2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
      <LearnNote title="What the curve tells you">Short-term yields track what the Federal Reserve is doing now; long-term yields reflect expected growth and inflation over many years. Normally longer loans pay more. When short yields rise above long ones (<b>inversion</b> <Info id="inversion" />), markets expect rate cuts — usually because they expect the economy to weaken.</LearnNote>
    </>
  );
}
