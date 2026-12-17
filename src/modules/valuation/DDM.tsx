/**
 * DDM — dividend discount model. A share is worth the present value of all
 * future dividends. Gordon (one-stage) and two-stage versions.
 */
import { ResponsiveContainer, ComposedChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useSettings } from '../../store/settings';
import { gordonGrowth, twoStageDdm, capm } from '../../lib/quant/valuation';
import { Summary, LearnNote, Steps } from '../../components/learn';
import { Section, Stat, Field, NumInput, Tabs, Badge, Btn } from '../../components/ui';
import { DataState, Skeleton } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { fmtPct, fmtPrice, isNum, signClass } from '../../lib/format';
import type { CalcStep } from '../../lib/quant/types';
import { useSec, EquityOnly } from '../shared';
import { useBase } from './base';

interface A { d0: number; r: number; g: number; g1: number; n: number; g2: number; model: 'gordon' | 'two' }

export default function DDM() {
  const sec = useSec({ symbol: 'KO', kind: 'equity' });
  const rf = useSettings((s) => s.riskFreeRate);
  const b = useBase(sec.kind === 'equity' ? sec.symbol : null);
  const [over, setOver] = useParam<Partial<A>>(`ddm:${sec.symbol}`, {});
  if (sec.kind !== 'equity') return <EquityOnly sec={sec} fn="DDM" />;
  if (!b.base) return b.error && !b.loading ? <DataState error={b.error} onRetry={b.reload} what="company data" /> : <div className="p-2"><Skeleton rows={8} /></div>;
  const base = b.base;
  const re = capm(rf, base.beta, 0.05);
  // Sustainable growth = ROE × retention ratio (the share of profit reinvested).
  const sustainable = isNum(base.roe) && isNum(base.payoutRatio) ? base.roe * (1 - base.payoutRatio) : undefined;
  const d: A = { d0: +(base.dividendPerShare ?? 0).toFixed(4), r: +re.toFixed(4), g: Math.min(0.05, Math.max(0, sustainable ?? 0.03)), g1: Math.min(0.12, Math.max(0, sustainable ?? 0.06)), n: 5, g2: 0.025, model: 'gordon' };
  const a = { ...d, ...over };
  const set = (p: Partial<A>) => setOver({ ...over, ...p });
  const gg = gordonGrowth(a.d0, a.r, a.g);
  const ts = twoStageDdm(a.d0, a.r, a.g1, a.n, a.g2);
  const value = a.model === 'gordon' ? gg.value : ts.value;
  const up = base.price && isNum(value) ? value / base.price - 1 : undefined;
  const noDiv = !(a.d0 > 0);

  const steps: CalcStep[] = a.model === 'gordon' ? [
    { label: 'Required return (CAPM default)', formula: 'r = rf + β × ERP', substituted: `${fmtPct(rf)} + ${base.beta.toFixed(2)} × 5%`, value: fmtPct(re), explain: 'You can overwrite r on the left.' },
    { label: "Next year's dividend", formula: 'D1 = D0 × (1 + g)', substituted: `${fmtPrice(a.d0)} × (1 + ${fmtPct(a.g)})`, value: fmtPrice(gg.d1) },
    { label: 'Value', formula: 'P = D1 / (r − g)', substituted: `${fmtPrice(gg.d1)} / (${fmtPct(a.r)} − ${fmtPct(a.g)})`, value: fmtPrice(gg.value), explain: 'A growing stream of dividends forever, discounted at r.' },
  ] : [
    { label: `PV of dividends, years 1–${a.n}`, formula: 'Σ D0(1+g1)ᵗ / (1+r)ᵗ', value: fmtPrice(ts.pvDividends), explain: `Dividends grow ${fmtPct(a.g1)} a year during the fast-growth stage.` },
    { label: `Terminal value at year ${a.n}`, formula: 'D_{n+1} / (r − g2)', value: fmtPrice(ts.terminal), explain: `After year ${a.n} growth settles at ${fmtPct(a.g2)} forever.` },
    { label: 'PV of terminal value', formula: `TV / (1+r)^${a.n}`, value: fmtPrice(ts.pvTerminal) },
    { label: 'Value', formula: 'PV dividends + PV terminal', value: fmtPrice(ts.value) },
  ];
  const chart = ts.rows.map((r) => ({ y: `Y${r.year}`, Dividend: r.dividend, 'Present value': r.pv }));

  return (
    <div className="p-2 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[13px] text-white font-semibold">{base.name} <span className="num text-accent">{sec.symbol}</span></span>
        {b.anyDemo && <Badge tone="demo">DEMO inputs</Badge>}
        <Tabs value={a.model} onChange={(v) => set({ model: v })} options={[{ value: 'gordon', label: 'Gordon growth' }, { value: 'two', label: 'Two-stage' }]} />
        <Btn size="xs" className="ml-auto" onClick={() => setOver({})}>Reset</Btn>
      </div>
      {noDiv && <div className="text-[11px] text-amber-200 border border-amber-700/50 bg-amber-900/20 rounded p-2">{sec.symbol} pays no dividend in the data, so a DDM can't value it. Enter a dividend to experiment, or use DCF instead. Try a dividend payer like KO, PG, JNJ or XOM.</div>}
      <div className="grid grid-cols-3 gap-2 border border-line rounded p-2">
        <Stat label="DDM value" info="ddm" value={isNum(value) ? fmtPrice(value) : 'n/a'} valueClass="text-accent text-[16px]" />
        <Stat label="Market price" value={fmtPrice(base.price)} />
        <Stat label="Up/downside" value={isNum(up) ? fmtPct(up, 1, true) : '—'} valueClass={signClass(up)} />
      </div>
      <Summary lines={[
        !isNum(value) ? 'Required return must be above the long-run growth rate.' : `Discounting dividends of ${fmtPrice(a.d0)} a year at ${fmtPct(a.r)} gives a value of ${fmtPrice(value)}${isNum(up) ? `, ${fmtPct(Math.abs(up), 0)} ${up >= 0 ? 'above' : 'below'} the market price` : ''}.`,
        isNum(sustainable) ? `Sustainable growth (ROE × share of profits kept) is about ${fmtPct(sustainable, 1)} — growth faster than this needs more borrowing or new shares.` : '',
        'The model is extremely sensitive to r − g: a 1-point change can move the value by 20–40%.',
      ]} />
      <div className="grid lg:grid-cols-[260px_1fr] gap-2">
        <Section title="Inputs">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Dividend / share (D0)" info="dividend"><NumInput value={a.d0} step={0.01} digits={4} onChange={(v) => set({ d0: v })} /></Field>
            <Field label="Required return r" info="cost-of-equity"><NumInput pct value={a.r} onChange={(v) => set({ r: v })} /></Field>
            {a.model === 'gordon' ? (
              <Field label="Growth g (forever)" info="gordon-growth"><NumInput pct value={a.g} onChange={(v) => set({ g: v })} /></Field>
            ) : (<>
              <Field label="Stage-1 growth"><NumInput pct value={a.g1} onChange={(v) => set({ g1: v })} /></Field>
              <Field label="Stage-1 years"><NumInput value={a.n} min={1} max={30} onChange={(v) => set({ n: Math.max(1, Math.min(30, Math.round(v))) })} /></Field>
              <Field label="Long-run growth" info="terminal-growth"><NumInput pct value={a.g2} onChange={(v) => set({ g2: v })} /></Field>
            </>)}
          </div>
          <div className="text-[10px] text-muted mt-2 num">Payout ratio {fmtPct(base.payoutRatio, 0)} · ROE {fmtPct(base.roe, 1)} · Beta {base.beta.toFixed(2)}</div>
        </Section>
        <ChartBox title="Projected dividends and their present value" height={190} name={`ddm-${sec.symbol}`}>
          <ResponsiveContainer>
            <ComposedChart data={chart}>
              <CartesianGrid stroke={RC.grid} vertical={false} />
              <XAxis dataKey="y" {...RC.axis} />
              <YAxis {...RC.axis} width={40} tickFormatter={(v) => `$${v.toFixed(2)}`} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => fmtPrice(v)} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="Dividend" fill={RC.colors[0]} />
              <Bar dataKey="Present value" fill={RC.colors[1]} />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>
      <Steps steps={steps} />
      <LearnNote title="When to use a DDM">Best for mature, stable dividend payers — utilities, consumer staples, big banks. Useless for companies that pay no dividend or that return cash mostly through buybacks.</LearnNote>
    </div>
  );
}
