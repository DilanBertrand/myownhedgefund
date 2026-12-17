/**
 * DCF — discounted cash flow valuation with WACC built from CAPM,
 * a WACC × terminal-growth sensitivity table and every step shown.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, ComposedChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useSettings } from '../../store/settings';
import { dcf, dcfSensitivity, wacc as calcWacc, waccSteps, capm } from '../../lib/quant/valuation';
import type { CalcStep } from '../../lib/quant/types';
import { Summary, LearnNote, Steps, Info } from '../../components/learn';
import { Field, NumInput, Section, Stat, Btn, Toggle, Badge } from '../../components/ui';
import { SourceBadge, DataState, Skeleton } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { fmtCompact, fmtPct, fmtPrice, isNum, signClass } from '../../lib/format';
import { useSec, EquityOnly } from '../shared';
import { useBase, type Base } from './base';

interface Assumptions {
  g1: number; g5: number; years: number; ebitMargin: number; taxRate: number; daPct: number; capexPct: number; nwcPct: number;
  rf: number; erp: number; beta: number; costOfDebt: number; terminalGrowth: number; midYear: boolean; waccOverride?: number;
}

function defaults(b: Base, rf: number): Assumptions {
  // Start near the company's recent growth, capped to something sane, and fade toward the long-run rate.
  const g = Math.min(0.25, Math.max(-0.05, b.revCagr ?? 0.06));
  return { g1: +g.toFixed(3), g5: 0.03, years: 5, ebitMargin: +b.ebitMargin.toFixed(3), taxRate: +b.taxRate.toFixed(3), daPct: +b.daPct.toFixed(3), capexPct: +b.capexPct.toFixed(3), nwcPct: 0.1,
    rf, erp: 0.05, beta: +b.beta.toFixed(2), costOfDebt: +b.costOfDebt.toFixed(3), terminalGrowth: 0.025, midYear: false };
}

/** Linear fade of growth from year-1 to final-year value. */
const growthPath = (a: Assumptions) => Array.from({ length: a.years }, (_, i) => (a.years === 1 ? a.g1 : a.g1 + ((a.g5 - a.g1) * i) / (a.years - 1)));

export default function DCF() {
  const sec = useSec();
  const rfDefault = useSettings((s) => s.riskFreeRate);
  const b = useBase(sec.kind === 'equity' ? sec.symbol : null);
  const [over, setOver] = useParam<Partial<Assumptions>>(`dcf:${sec.symbol}`, {});
  if (sec.kind !== 'equity') return <EquityOnly sec={sec} fn="DCF" />;
  if (!b.base) return b.error && !b.loading ? <DataState error={b.error} onRetry={b.reload} what="financials for the DCF" /> : <div className="p-2"><Skeleton rows={10} /></div>;
  const a: Assumptions = { ...defaults(b.base, rfDefault), ...over };
  const set = (patch: Partial<Assumptions>) => setOver({ ...over, ...patch });
  return <DcfView base={b.base} a={a} set={set} reset={() => setOver({})} symbol={sec.symbol} badges={<>{b.metas.map((m, i) => <SourceBadge key={i} meta={m} compact={i > 0} />)}</>} demo={b.anyDemo} />;
}

function DcfView({ base, a, set, reset, symbol, badges, demo }: { base: Base; a: Assumptions; set: (p: Partial<Assumptions>) => void; reset: () => void; symbol: string; badges: React.ReactNode; demo: boolean }) {
  const re = capm(a.rf, a.beta, a.erp);
  const wIn = { equity: base.marketCap, debt: Math.max(0, base.totalDebt), costOfEquity: re, costOfDebt: a.costOfDebt, taxRate: a.taxRate };
  const W = a.waccOverride ?? calcWacc(wIn);
  const inputs = { revenue: base.revenue, growth: growthPath(a), ebitMargin: a.ebitMargin, taxRate: a.taxRate, daPct: a.daPct, capexPct: a.capexPct, nwcPct: a.nwcPct, wacc: W, terminalGrowth: a.terminalGrowth, netDebt: base.netDebt, shares: base.shares, midYear: a.midYear };
  const r = useMemo(() => dcf(inputs), [JSON.stringify(inputs)]); // eslint-disable-line react-hooks/exhaustive-deps
  const waccs = [-0.02, -0.01, 0, 0.01, 0.02].map((d) => W + d);
  const gs = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => a.terminalGrowth + d);
  const sens = useMemo(() => dcfSensitivity(inputs, waccs, gs), [JSON.stringify(inputs)]); // eslint-disable-line react-hooks/exhaustive-deps
  const upside = base.price && isNum(r.perShare) ? r.perShare / base.price - 1 : undefined;

  const steps: CalcStep[] = [
    { label: 'Cost of equity (CAPM)', formula: 're = rf + β × ERP', substituted: `${fmtPct(a.rf)} + ${a.beta.toFixed(2)} × ${fmtPct(a.erp)}`, value: fmtPct(re), explain: 'The return shareholders demand for owning a stock this volatile.' },
    ...waccSteps(wIn).map((s) => (s.label === 'WACC' && a.waccOverride !== undefined ? { ...s, value: `${fmtPct(W)} (manual)` } : s)),
    { label: `Free cash flow, year 1`, formula: 'FCFF = EBIT×(1−t) + D&A − CapEx − ΔNWC', substituted: `${fmtCompact(r.years[0].nopat)} + ${fmtCompact(r.years[0].da)} − ${fmtCompact(r.years[0].capex)} − ${fmtCompact(r.years[0].dNwc)}`, value: fmtCompact(r.years[0].fcf), explain: 'Cash the business generates for all investors after reinvesting.' },
    { label: 'Sum of discounted FCF', formula: 'Σ FCFₜ / (1+WACC)ᵗ', value: fmtCompact(r.sumPv), explain: `Each year's cash is worth less today the further away it is.` },
    { label: 'Terminal value', formula: 'TV = FCF_N × (1+g) / (WACC − g)', substituted: `${fmtCompact(r.years[r.years.length - 1].fcf)} × (1+${fmtPct(a.terminalGrowth)}) / (${fmtPct(W)} − ${fmtPct(a.terminalGrowth)})`, value: fmtCompact(r.terminalValue), explain: 'Value of all cash flows after the forecast, assuming steady growth forever.' },
    { label: 'PV of terminal value', formula: `TV / (1+WACC)^${a.years}`, value: fmtCompact(r.pvTerminal) },
    { label: 'Enterprise value', formula: 'Σ PV(FCF) + PV(TV)', value: fmtCompact(r.enterpriseValue), explain: 'What the whole business is worth to lenders and shareholders together.' },
    { label: 'Equity value', formula: 'EV − net debt', substituted: `${fmtCompact(r.enterpriseValue)} − ${fmtCompact(base.netDebt)}`, value: fmtCompact(r.equityValue), explain: 'Pay off the debt (net of cash); what is left belongs to shareholders.' },
    { label: 'Value per share', formula: 'Equity value / diluted shares', substituted: `${fmtCompact(r.equityValue)} / ${fmtCompact(base.shares)}`, value: fmtPrice(r.perShare) },
  ];

  const summary = [
    !r.valid ? 'WACC must be higher than terminal growth, otherwise the formula assumes the company grows faster than its discount rate forever — no finite value.' :
      `With these assumptions ${base.name} is worth about ${fmtPrice(r.perShare)} per share${base.price ? ` vs a market price of ${fmtPrice(base.price)} — ${upside! >= 0 ? `${fmtPct(upside, 0)} upside` : `${fmtPct(-upside!, 0)} downside`}` : ''}.`,
    r.valid && `${fmtPct(r.terminalShare, 0)} of the value comes from the terminal value${r.terminalShare > 0.75 ? ' — the answer depends heavily on what happens after year ' + a.years + ', so treat it with caution' : ''}.`,
    r.valid && `Moving WACC by ±1 point changes the value to between ${fmtPrice(Math.min(sens[1][2], sens[3][2]))} and ${fmtPrice(Math.max(sens[1][2], sens[3][2]))}. A DCF is a range, not a number.`,
  ].filter(Boolean) as string[];

  const chart = r.years.map((y) => ({ year: `Y${y.year}`, FCF: y.fcf, 'Present value': y.pv }));
  const sensRows = waccs.map((w, i) => ({ w, vals: sens[i] }));

  return (
    <div className="p-2 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[13px] text-white font-semibold">{base.name} <span className="num text-accent">{symbol}</span></span>
        {demo && <Badge tone="demo" title="Some inputs are DEMO data — add API keys in Settings">DEMO inputs</Badge>}
        <span className="ml-auto flex gap-2 items-center">{badges}<Btn size="xs" onClick={reset}>Reset to company data</Btn></span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-line rounded p-2">
        <Stat label="Value / share" info="implied-value" value={r.valid ? fmtPrice(r.perShare) : 'n/a'} valueClass="text-accent text-[16px]" />
        <Stat label="Market price" value={fmtPrice(base.price)} />
        <Stat label="Upside" info="margin-of-safety" value={isNum(upside) ? fmtPct(upside, 1, true) : '—'} valueClass={signClass(upside)} />
        <Stat label="WACC" info="wacc" value={fmtPct(W)} sub={`Terminal g ${fmtPct(a.terminalGrowth, 1)}`} />
      </div>
      <Summary lines={summary} />
      <div className="grid lg:grid-cols-[minmax(250px,320px)_1fr] gap-2">
        <Section title="Assumptions (edit any)">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <Field label="Growth year 1" info="revenue" hint={isNum(base.revCagr) ? `5y history: ${fmtPct(base.revCagr, 1)}` : undefined}><NumInput pct value={a.g1} onChange={(v) => set({ g1: v })} /></Field>
            <Field label={`Growth year ${a.years}`}><NumInput pct value={a.g5} onChange={(v) => set({ g5: v })} /></Field>
            <Field label="Forecast years"><NumInput value={a.years} min={3} max={10} onChange={(v) => set({ years: Math.round(Math.min(10, Math.max(3, v))) })} /></Field>
            <Field label="EBIT margin" info="operating-margin"><NumInput pct value={a.ebitMargin} onChange={(v) => set({ ebitMargin: v })} /></Field>
            <Field label="Tax rate"><NumInput pct value={a.taxRate} onChange={(v) => set({ taxRate: v })} /></Field>
            <Field label="D&A % revenue" info="da"><NumInput pct value={a.daPct} onChange={(v) => set({ daPct: v })} /></Field>
            <Field label="CapEx % revenue" info="capex"><NumInput pct value={a.capexPct} onChange={(v) => set({ capexPct: v })} /></Field>
            <Field label="ΔNWC % Δrevenue" info="nwc"><NumInput pct value={a.nwcPct} onChange={(v) => set({ nwcPct: v })} /></Field>
            <Field label="Risk-free rate" info="risk-free-rate"><NumInput pct value={a.rf} onChange={(v) => set({ rf: v })} /></Field>
            <Field label="Equity risk premium" info="erp"><NumInput pct value={a.erp} onChange={(v) => set({ erp: v })} /></Field>
            <Field label="Beta" info="beta"><NumInput value={a.beta} step={0.05} onChange={(v) => set({ beta: v })} digits={2} /></Field>
            <Field label="Cost of debt" info="cost-of-debt"><NumInput pct value={a.costOfDebt} onChange={(v) => set({ costOfDebt: v })} /></Field>
            <Field label="Terminal growth" info="terminal-growth"><NumInput pct value={a.terminalGrowth} onChange={(v) => set({ terminalGrowth: v })} /></Field>
            <Field label="WACC override" info="wacc" hint="blank = computed"><input type="number" step={0.1} className="w-full bg-ink border border-line rounded px-1.5 py-0.5 num text-[12px]" value={a.waccOverride !== undefined ? +(a.waccOverride * 100).toFixed(3) : ''} placeholder={(calcWacc(wIn) * 100).toFixed(2)} onChange={(e) => { const v = parseFloat(e.target.value); set({ waccOverride: Number.isFinite(v) ? v / 100 : undefined }); }} /></Field>
          </div>
          <div className="mt-2 flex items-center gap-1"><Toggle checked={a.midYear} onChange={(v) => set({ midYear: v })} label="Mid-year discounting" /><Info id="mid-year" /></div>
          <div className="mt-2 text-[10px] text-muted space-y-0.5 num">
            <div>Base revenue {fmtCompact(base.revenue)} · Net debt {fmtCompact(base.netDebt)} · Shares {fmtCompact(base.shares)} · Mkt cap {fmtCompact(base.marketCap)}</div>
          </div>
        </Section>
        <div className="space-y-2 min-w-0">
          <ChartBox title="Projected free cash flow and its present value" info="fcff" height={180} name={`dcf-${symbol}`}>
            <ResponsiveContainer>
              <ComposedChart data={chart}>
                <CartesianGrid stroke={RC.grid} vertical={false} />
                <XAxis dataKey="year" {...RC.axis} />
                <YAxis {...RC.axis} tickFormatter={(v) => fmtCompact(v, 0)} width={48} />
                <Tooltip {...RC.tooltip} formatter={(v: number) => fmtCompact(v)} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="FCF" fill={RC.colors[0]} />
                <Bar dataKey="Present value" fill={RC.colors[1]} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartBox>
          <Section title="Sensitivity: value per share by WACC (rows) × terminal growth (columns)" info="sensitivity">
            <div className="overflow-auto">
              <table className="w-full text-[11px] num">
                <thead><tr><th className="text-left text-muted font-normal px-1">WACC \ g</th>{gs.map((g) => <th key={g} className={`px-1 font-normal text-right ${g === a.terminalGrowth ? 'text-accent' : 'text-muted'}`}>{fmtPct(g, 1)}</th>)}</tr></thead>
                <tbody>{sensRows.map((row) => (
                  <tr key={row.w}><td className={`px-1 ${row.w === W ? 'text-accent' : 'text-muted'}`}>{fmtPct(row.w, 1)}</td>
                    {row.vals.map((v, j) => {
                      const u = base.price && isNum(v) ? v / base.price - 1 : undefined;
                      const center = row.w === W && j === 2;
                      return <td key={j} className={`px-1 text-right ${center ? 'outline outline-1 outline-accent' : ''}`} style={{ background: isNum(u) ? (u >= 0 ? `rgba(16,185,129,${Math.min(0.5, Math.abs(u))})` : `rgba(244,63,94,${Math.min(0.5, Math.abs(u))})`) : undefined }}>{isNum(v) ? fmtPrice(v) : 'n/a'}</td>;
                    })}
                  </tr>))}
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-muted mt-1">Green = above today's price, red = below. The outlined cell is your base case.</p>
          </Section>
        </div>
      </div>
      <Section title="Projection">
        <DataTable csvName={`dcf-${symbol}`} rows={r.years} rowKey={(y) => String(y.year)} columns={[
          { key: 'year', label: 'Year', value: (y) => y.year, align: 'left' },
          { key: 'rev', label: 'Revenue', info: 'revenue', value: (y) => y.revenue, render: (y) => <span className="num">{fmtCompact(y.revenue)}</span> },
          { key: 'ebit', label: 'EBIT', info: 'ebit', value: (y) => y.ebit, render: (y) => <span className="num">{fmtCompact(y.ebit)}</span> },
          { key: 'nopat', label: 'NOPAT', info: 'nopat', value: (y) => y.nopat, render: (y) => <span className="num">{fmtCompact(y.nopat)}</span> },
          { key: 'da', label: '+ D&A', info: 'da', value: (y) => y.da, render: (y) => <span className="num">{fmtCompact(y.da)}</span> },
          { key: 'capex', label: '− CapEx', info: 'capex', value: (y) => y.capex, render: (y) => <span className="num">{fmtCompact(y.capex)}</span> },
          { key: 'nwc', label: '− ΔNWC', info: 'nwc', value: (y) => y.dNwc, render: (y) => <span className="num">{fmtCompact(y.dNwc)}</span> },
          { key: 'fcf', label: 'FCFF', info: 'fcff', value: (y) => y.fcf, render: (y) => <span className="num text-zinc-100">{fmtCompact(y.fcf)}</span> },
          { key: 'df', label: 'Discount factor', value: (y) => y.discountFactor, render: (y) => <span className="num">{y.discountFactor.toFixed(4)}</span> },
          { key: 'pv', label: 'PV', value: (y) => y.pv, render: (y) => <span className="num text-accent">{fmtCompact(y.pv)}</span> },
        ]} />
      </Section>
      <Steps steps={steps} title="Step-by-step: from cash flows to value per share" />
      <LearnNote title="How to use a DCF">Change one assumption at a time and watch the value move. Ask: what growth and margin does today's price <i>imply</i>? If you need heroic assumptions to justify the price, the stock is priced for perfection. Terminal growth should stay at or below long-run GDP growth (about 2–3%).</LearnNote>
    </div>
  );
}
