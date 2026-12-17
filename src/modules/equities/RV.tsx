/**
 * RV — Relative value: the company's valuation, growth and profitability
 * side by side with peers, with the peer median and a percentile rank.
 */
import { useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, ReferenceLine } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { Summary, LearnNote } from '../../components/learn';
import { Section, Btn, Input, Select, Badge } from '../../components/ui';
import { DataState, Skeleton, SourceBadge } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtMoney, fmtMult, fmtPct, isNum } from '../../lib/format';
import { median } from '../../lib/quant/valuation';
import { useWorkspace } from '../../store/workspace';
import { useSec, EquityOnly } from '../shared';
import { usePeerSet, type PeerRow } from '../valuation/peers';

type K = 'pe' | 'forwardPe' | 'evEbitda' | 'ps' | 'pb' | 'grossMargin' | 'operatingMargin' | 'netMargin' | 'roe' | 'revenueGrowth' | 'dividendYield' | 'debtToEquity' | 'beta';
const METRICS: { k: K; label: string; info: string; pct?: boolean; lowerBetter?: boolean }[] = [
  { k: 'pe', label: 'P/E', info: 'pe', lowerBetter: true }, { k: 'forwardPe', label: 'Fwd P/E', info: 'forward-pe', lowerBetter: true },
  { k: 'evEbitda', label: 'EV/EBITDA', info: 'ev-ebitda', lowerBetter: true }, { k: 'ps', label: 'P/S', info: 'ps', lowerBetter: true }, { k: 'pb', label: 'P/B', info: 'pb', lowerBetter: true },
  { k: 'grossMargin', label: 'Gross mgn', info: 'gross-margin', pct: true }, { k: 'operatingMargin', label: 'Op. mgn', info: 'operating-margin', pct: true },
  { k: 'netMargin', label: 'Net mgn', info: 'net-margin', pct: true }, { k: 'roe', label: 'ROE', info: 'roe', pct: true },
  { k: 'revenueGrowth', label: 'Rev growth', info: 'yoy', pct: true }, { k: 'dividendYield', label: 'Div yld', info: 'dividend-yield', pct: true },
  { k: 'debtToEquity', label: 'Debt/Eq', info: 'debt-to-equity', lowerBetter: true }, { k: 'beta', label: 'Beta', info: 'beta' },
];
const fmt = (m: (typeof METRICS)[number], v?: number) => (!isNum(v) ? '—' : m.pct ? fmtPct(v, 1) : m.k === 'beta' || m.k === 'debtToEquity' ? v.toFixed(2) : fmtMult(v));
/** Valuation multiples are meaningless when negative (losses) or absurdly high. */
const valid = (m: (typeof METRICS)[number], v?: number) => isNum(v) && (m.pct || m.k === 'beta' || (v > 0 && v < 500));

export default function RV() {
  const sec = useSec();
  const [extra, setExtra] = useParam<string[]>('extra', []);
  const [removed, setRemoved] = useParam<string[]>('removed', []);
  const [chartK, setChartK] = useParam<K>('chart', 'pe');
  const [add, setAdd] = useState('');
  const { peers, rows } = usePeerSet(sec.kind === 'equity' ? sec.symbol : null, extra, removed);
  const data = rows.data ?? [];
  const meds = useMemo(() => Object.fromEntries(METRICS.map((m) => [m.k, median(data.filter((r) => !r.isTarget).map((r) => r[m.k] as number).filter((v) => valid(m, v)))])), [data]);
  if (sec.kind !== 'equity') return <EquityOnly sec={sec} fn="RV" />;
  if (peers.error && !peers.data) return <DataState error={peers.error} onRetry={peers.reload} what="peer list" />;
  if (!rows.data) return <div className="p-2"><Skeleton rows={8} /></div>;

  const target = data.find((r) => r.isTarget);
  const columns: Column<PeerRow>[] = [
    { key: 'sym', label: 'Ticker', align: 'left', sticky: true, value: (r) => r.symbol, render: (r) => (
      <span className="inline-flex items-center gap-1">
        {r.symbol === 'Peer median' ? <span className="text-accent">Peer median</span> : <button className={`num hover:underline ${r.isTarget ? 'text-accent font-bold' : 'text-zinc-200'}`} onClick={() => useWorkspace.getState().openFunction('DES', { symbol: r.symbol, kind: 'equity' }, { newPanel: true })}>{r.symbol}</button>}
        {r.meta?.demo && <Badge tone="demo">demo</Badge>}
        {!r.isTarget && r.symbol !== 'Peer median' && <button data-no-export="true" title="Remove from peers" className="text-muted hover:text-down" onClick={() => setRemoved([...removed, r.symbol])}>×</button>}
      </span>) },
    { key: 'mcap', label: 'Mkt cap', info: 'market-cap', value: (r) => r.marketCap, render: (r) => <span className="num">{fmtMoney(r.marketCap)}</span> },
    ...METRICS.map((m): Column<PeerRow> => ({
      key: m.k, label: m.label, info: m.info, value: (r) => r[m.k] as number,
      render: (r) => {
        const v = r[m.k] as number | undefined, med = meds[m.k];
        const better = isNum(v) && isNum(med) && valid(m, v) && m.k !== 'beta' ? (m.lowerBetter ? v < med : v > med) : undefined;
        return <span className={`num ${better === undefined ? '' : better ? 'text-up' : 'text-down'}`}>{r.error ? '×' : fmt(m, v)}</span>;
      },
    })),
  ];
  const medRow: PeerRow = { symbol: 'Peer median', ...Object.fromEntries(METRICS.map((m) => [m.k, meds[m.k]])) } as PeerRow;

  const pctRank = (k: K) => {
    const m = METRICS.find((x) => x.k === k)!;
    const vals = data.map((r) => r[k] as number).filter((v) => valid(m, v));
    const tv = target?.[k] as number | undefined;
    if (!isNum(tv) || vals.length < 3) return undefined;
    return vals.filter((v) => v < tv).length / (vals.length - 1);
  };
  const summary: string[] = [];
  if (target) {
    const pe = target.pe, mpe = meds.pe;
    if (isNum(pe) && isNum(mpe) && pe > 0) summary.push(`${sec.symbol} trades at ${fmtMult(pe)} earnings vs a peer median of ${fmtMult(mpe)} — a ${pe > mpe ? `${fmtPct(pe / mpe - 1, 0)} premium` : `${fmtPct(1 - pe / mpe, 0)} discount`}.`);
    const om = target.operatingMargin, mom = meds.operatingMargin;
    if (isNum(om) && isNum(mom)) summary.push(`Its operating margin (${fmtPct(om, 1)}) is ${om > mom ? 'above' : 'below'} peers (${fmtPct(mom, 1)}) — ${om > mom ? 'a premium valuation can be justified by better profitability' : 'lower profitability can explain a discount'}.`);
    const rg = target.revenueGrowth, mrg = meds.revenueGrowth;
    if (isNum(rg) && isNum(mrg)) summary.push(`Revenue is growing ${fmtPct(rg, 1)} vs ${fmtPct(mrg, 1)} for peers.`);
    summary.push('Cheap vs peers is not automatically good: check whether lower growth, margins or higher debt explain the gap.');
  }
  const chartData = data.filter((r) => valid(METRICS.find((m) => m.k === chartK)!, r[chartK] as number)).map((r) => ({ s: r.symbol, v: (r[chartK] as number) * (METRICS.find((m) => m.k === chartK)!.pct ? 100 : 1), t: r.isTarget })).sort((a, b) => b.v - a.v);
  const cm = METRICS.find((m) => m.k === chartK)!;

  return (
    <div className="p-2 space-y-2">
      <Summary lines={summary} />
      <Section title={`${sec.symbol} vs peers`} right={<span className="flex gap-1 items-center" data-no-export="true">
        <Input value={add} onChange={(e) => setAdd(e.target.value.toUpperCase())} placeholder="Add peer" className="w-20" onKeyDown={(e) => { if (e.key === 'Enter' && add) { setExtra([...extra, add]); setRemoved(removed.filter((x) => x !== add)); setAdd(''); } }} />
        <Btn size="xs" onClick={() => { if (add) { setExtra([...extra, add]); setRemoved(removed.filter((x) => x !== add)); setAdd(''); } }}>Add</Btn>
        {(extra.length > 0 || removed.length > 0) && <Btn size="xs" variant="ghost" onClick={() => { setExtra([]); setRemoved([]); }}>Reset</Btn>}
        {peers.data && <SourceBadge meta={peers.data.meta} compact />}
      </span>}>
        <DataTable rows={[...data, medRow]} columns={columns} rowKey={(r) => r.symbol} csvName={`comps-${sec.symbol}`} rowClass={(r) => (r.isTarget ? 'bg-accent/10' : r.symbol === 'Peer median' ? 'border-t border-accent/40 text-accent' : undefined)} />
        <p className="text-[10px] text-muted mt-1">Green = better than the peer median (cheaper multiple, or higher margin/return). Negative or extreme multiples are excluded from medians.</p>
      </Section>
      <ChartBox title={<span className="inline-flex items-center gap-2">Compare <Select value={chartK} onChange={setChartK} options={METRICS.map((m) => ({ value: m.k, label: m.label }))} /></span>} info={cm.info} height={200} name={`rv-${chartK}`}
        right={isNum(pctRank(chartK)) ? <span className="text-[10px] text-muted">{sec.symbol} percentile: <span className="text-accent num">{Math.round(pctRank(chartK)! * 100)}</span></span> : undefined}>
        <ResponsiveContainer>
          <BarChart data={chartData}>
            <CartesianGrid stroke={RC.grid} vertical={false} />
            <XAxis dataKey="s" {...RC.axis} interval={0} />
            <YAxis {...RC.axis} width={40} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => (cm.pct ? `${v.toFixed(1)}%` : v.toFixed(2))} />
            {isNum(meds[chartK]) && <ReferenceLine y={meds[chartK] * (cm.pct ? 100 : 1)} stroke="#7d8a99" strokeDasharray="4 3" label={{ value: 'median', fill: '#7d8a99', fontSize: 10, position: 'right' }} />}
            <Bar dataKey="v">{chartData.map((d) => <Cell key={d.s} fill={d.t ? RC.colors[0] : '#3a4756'} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartBox>
      <LearnNote title="Comparable companies">Investors price similar businesses similarly. A company trading at a lower multiple than its peers is either a bargain or has a reason — slower growth, thinner margins, more debt or more risk. Your job is to find out which. Open <b>MULT</b> to turn these peer multiples into an implied share price.</LearnNote>
    </div>
  );
}
