/**
 * MULT — value a company by applying its peers' valuation multiples
 * (P/E, EV/EBITDA, P/S, P/B) to its own earnings, EBITDA, sales and book value.
 */
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { Summary, LearnNote, Steps } from '../../components/learn';
import { Section, Stat, Badge, Btn } from '../../components/ui';
import { DataState, Skeleton } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { fmtCompact, fmtMult, fmtPct, fmtPrice, isNum, signClass } from '../../lib/format';
import { median } from '../../lib/quant/valuation';
import { percentile } from '../../lib/quant/stats';
import { useWorkspace } from '../../store/workspace';
import type { CalcStep } from '../../lib/quant/types';
import { useSec, EquityOnly } from '../shared';
import { useBase } from './base';
import { usePeerSet } from './peers';

interface Method { name: string; info: string; mult: 'pe' | 'evEbitda' | 'ps' | 'pb'; metric: string; figure?: number; ev?: boolean }

export default function MULT() {
  const sec = useSec();
  const sym = sec.kind === 'equity' ? sec.symbol : null;
  const [extra] = useParam<string[]>('extra', []);
  const b = useBase(sym);
  const { rows } = usePeerSet(sym, extra, []);
  if (sec.kind !== 'equity') return <EquityOnly sec={sec} fn="MULT" />;
  if (!b.base || !rows.data) return b.error && !b.loading ? <DataState error={b.error} onRetry={b.reload} what="company data" /> : <div className="p-2"><Skeleton rows={8} /></div>;
  const base = b.base, m = b.met.data?.data;
  const peers = rows.data.filter((r) => !r.isTarget && !r.error);
  const shares = base.shares;
  const methods: Method[] = [
    { name: 'P/E × EPS', info: 'pe', mult: 'pe', metric: 'EPS', figure: base.eps },
    { name: 'EV/EBITDA × EBITDA', info: 'ev-ebitda', mult: 'evEbitda', metric: 'EBITDA', figure: base.ebitda, ev: true },
    { name: 'P/S × sales per share', info: 'ps', mult: 'ps', metric: 'Sales / share', figure: m?.revenuePerShare ?? (base.revenue && shares ? base.revenue / shares : undefined) },
    { name: 'P/B × book per share', info: 'pb', mult: 'pb', metric: 'Book / share', figure: m?.bookValuePerShare },
  ];
  // Convert a multiple into a share price. EV multiples need net debt removed first.
  const toPrice = (meth: Method, mult: number) => (!isNum(meth.figure) || !isNum(mult) ? NaN : meth.ev ? (mult * meth.figure - base.netDebt) / shares : mult * meth.figure);
  const res = methods.map((meth) => {
    const vals = peers.map((p) => p[meth.mult] as number | undefined).filter((v): v is number => isNum(v) && v > 0 && v < 300);
    const med = median(vals), lo = percentile(vals, 0.25), hi = percentile(vals, 0.75);
    return { ...meth, n: vals.length, med, lo, hi, own: m?.[meth.mult], price: toPrice(meth, med), pLo: toPrice(meth, lo), pHi: toPrice(meth, hi) };
  }).filter((r) => r.n >= 2 && isNum(r.figure) && (r.figure as number) > 0);
  const avg = res.length ? res.reduce((s, r) => s + r.price, 0) / res.length : NaN;
  const up = base.price && isNum(avg) ? avg / base.price - 1 : undefined;
  const chart = res.map((r) => ({ name: r.name.split(' ×')[0], range: [Math.min(r.pLo, r.pHi), Math.max(r.pLo, r.pHi)], med: r.price }));
  const steps: CalcStep[] = res.flatMap((r) => [{
    label: r.name, formula: r.ev ? '(median EV/EBITDA × EBITDA − net debt) / shares' : `median ${r.name.split(' ×')[0]} × ${r.metric}`,
    substituted: r.ev ? `(${fmtMult(r.med)} × ${fmtCompact(r.figure)} − ${fmtCompact(base.netDebt)}) / ${fmtCompact(shares)}` : `${fmtMult(r.med)} × ${fmtPrice(r.figure)}`,
    value: fmtPrice(r.price), explain: `Median of ${r.n} peers. Middle-half range ${fmtPrice(Math.min(r.pLo, r.pHi))}–${fmtPrice(Math.max(r.pLo, r.pHi))}.`,
  }]);

  return (
    <div className="p-2 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[13px] text-white font-semibold">{base.name} <span className="num text-accent">{sec.symbol}</span></span>
        {b.anyDemo && <Badge tone="demo">DEMO inputs</Badge>}
        <span className="text-[10px] text-muted">Peers: {peers.map((p) => p.symbol).join(', ')}</span>
        <Btn size="xs" className="ml-auto" onClick={() => useWorkspace.getState().openFunction('RV', sec)}>Edit peers in RV</Btn>
      </div>
      <div className="grid grid-cols-3 gap-2 border border-line rounded p-2">
        <Stat label="Average implied price" info="implied-value" value={fmtPrice(avg)} valueClass="text-accent text-[16px]" />
        <Stat label="Market price" value={fmtPrice(base.price)} />
        <Stat label="Up/downside" value={isNum(up) ? fmtPct(up, 1, true) : '—'} valueClass={signClass(up)} />
      </div>
      <Summary lines={[
        res.length ? `Applying peer median multiples gives values from ${fmtPrice(Math.min(...res.map((r) => r.price)))} to ${fmtPrice(Math.max(...res.map((r) => r.price)))} per share (average ${fmtPrice(avg)}).` : 'Not enough peer data to value this company by multiples.',
        isNum(up) ? `If ${sec.symbol} traded like a typical peer it would be ${up >= 0 ? 'worth more' : 'worth less'} than today's price (${fmtPct(up, 0, true)}).` : '',
        'Methods disagreeing a lot usually means the company is unusual (e.g. very high margins inflate P/S value, heavy debt distorts P/E vs EV/EBITDA).',
      ]} />
      <ChartBox title="Football field: implied price ranges (25th–75th percentile of peers)" info="comps" height={Math.max(140, res.length * 44)} name={`mult-${sec.symbol}`}>
        <ResponsiveContainer>
          <BarChart data={chart} layout="vertical" margin={{ left: 10, right: 20 }}>
            <CartesianGrid stroke={RC.grid} horizontal={false} />
            <XAxis type="number" {...RC.axis} domain={['auto', 'auto']} tickFormatter={(v) => `$${v.toFixed(0)}`} />
            <YAxis type="category" dataKey="name" {...RC.axis} width={80} />
            <Tooltip {...RC.tooltip} formatter={(v: number | number[]) => (Array.isArray(v) ? `${fmtPrice(v[0])} – ${fmtPrice(v[1])}` : fmtPrice(v))} />
            <Bar dataKey="range" fill={RC.colors[1]} barSize={18} />
            {base.price && <ReferenceLine x={base.price} stroke={RC.colors[0]} strokeWidth={2} label={{ value: 'price', fill: RC.colors[0], fontSize: 10, position: 'top' }} />}
          </BarChart>
        </ResponsiveContainer>
      </ChartBox>
      <Section title="Method detail">
        <DataTable rows={res} rowKey={(r) => r.name} csvName={`multiples-${sec.symbol}`} columns={[
          { key: 'm', label: 'Method', align: 'left', value: (r) => r.name },
          { key: 'own', label: `${sec.symbol} multiple`, value: (r) => r.own, render: (r) => <span className="num">{fmtMult(r.own)}</span> },
          { key: 'med', label: 'Peer median', value: (r) => r.med, render: (r) => <span className="num">{fmtMult(r.med)}</span> },
          { key: 'fig', label: 'Company figure', value: (r) => r.figure, render: (r) => <span className="num">{r.ev ? fmtCompact(r.figure) : fmtPrice(r.figure)}</span> },
          { key: 'p', label: 'Implied price', value: (r) => r.price, render: (r) => <span className="num text-accent">{fmtPrice(r.price)}</span> },
          { key: 'u', label: 'vs price', value: (r) => (base.price ? r.price / base.price - 1 : undefined), render: (r) => { const u = base.price ? r.price / base.price - 1 : undefined; return <span className={`num ${signClass(u)}`}>{isNum(u) ? fmtPct(u, 1, true) : '—'}</span>; } },
        ]} />
      </Section>
      <Steps steps={steps} title="Calculation for each method" />
      <LearnNote title="Which multiple to trust?">Use <b>P/E</b> for steady profitable companies, <b>EV/EBITDA</b> when debt levels differ between peers (it is capital-structure neutral), <b>P/S</b> for young companies with no profits yet, and <b>P/B</b> for banks and insurers whose assets are mostly financial.</LearnNote>
    </div>
  );
}
