/**
 * FUND — perpetual-futures funding rates, open interest and funding history (Binance USDⓈ-M).
 * Funding is paid every 8 hours, so annualised ≈ rate × 3 × 365.
 */
import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, ReferenceLine } from 'recharts';
import { useData } from '../../lib/data/useData';
import { binance } from '../../lib/data/market';
import { useParam } from '../../components/PanelContext';
import { useWorkspace } from '../../store/workspace';
import { DataTable } from '../../components/DataTable';
import { ChartBox, RC } from '../../components/ChartBox';
import { Summary, LearnNote } from '../../components/learn';
import { DataState, Skeleton, SourceBadge } from '../../components/data';
import { Stat } from '../../components/ui';
import { fmtPct, fmtPrice, fmtMoney, signClass } from '../../lib/format';

const ann = (r: number) => r * 3 * 365;

export default function FUND() {
  const idx = useData('binance:premiumIndex', () => binance.premiumIndex(), { refreshMs: 60_000, maxAgeMs: 60_000 });
  const [sel, setSel] = useParam<string>('sym', 'BTC');
  const hist = useData(`binance:funding:${sel}`, () => binance.fundingHistory(sel, 120), { maxAgeMs: 10 * 60_000 });
  const oi = useData(`binance:oi:${sel}`, () => binance.openInterest(sel), { refreshMs: 60_000, maxAgeMs: 60_000 });

  const rows = useMemo(() => (idx.data ?? []).filter((r) => r.symbol.endsWith('USDT') && +r.lastFundingRate !== 0)
    .map((r) => ({ sym: r.symbol.replace(/USDT$/, ''), rate: +r.lastFundingRate, mark: +r.markPrice, index: +r.indexPrice, basis: +r.markPrice / +r.indexPrice - 1, next: r.nextFundingTime })), [idx.data]);

  if (idx.error && !idx.data) return (
    <div className="p-2 space-y-2">
      <DataState error={idx.error} onRetry={idx.reload} what="Binance futures funding rates" />
      <LearnNote title="Why this might fail">Binance's futures API (fapi.binance.com) is blocked in some countries, including the US and UK, and has no public mirror. Funding rates are not available from another free, browser-friendly source, so this screen shows an error rather than made-up numbers.</LearnNote>
    </div>
  );
  if (!idx.data) return <div className="p-2"><Skeleton rows={10} /></div>;
  const big = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE'].map((s) => rows.find((r) => r.sym === s)).filter(Boolean) as typeof rows;
  const avg = big.length ? big.reduce((s, r) => s + r.rate, 0) / big.length : 0;
  const cur = rows.find((r) => r.sym === sel);
  const h = (hist.data ?? []).map((x) => ({ t: new Date(x.fundingTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), r: +x.fundingRate * 100 }));
  const posShare = rows.filter((r) => r.rate > 0).length / (rows.length || 1);
  return (
    <div className="p-2 space-y-2">
      <div className="flex justify-between items-center"><span className="text-[11px] text-muted">Binance USDⓈ-M perpetuals · {rows.length} contracts</span><SourceBadge meta={{ source: 'Binance Futures', asOf: idx.updatedAt ?? Date.now(), delay: 'Real-time' }} /></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-line rounded p-2">
        <Stat label={`${sel} funding (8h)`} info="funding-rate" value={fmtPct(cur?.rate, 4)} valueClass={signClass(cur?.rate)} sub={cur ? `${fmtPct(ann(cur.rate), 1)} a year` : undefined} />
        <Stat label="Mark price" info="mark-price" value={fmtPrice(cur?.mark)} sub={cur ? `basis ${fmtPct(cur.basis, 3, true)} vs index` : undefined} />
        <Stat label="Open interest" info="open-interest" value={oi.data ? `${(+oi.data.openInterest).toLocaleString(undefined, { maximumFractionDigits: 0 })} ${sel}` : '—'} sub={oi.data && cur ? fmtMoney(+oi.data.openInterest * cur.mark) : undefined} />
        <Stat label="Contracts with positive funding" value={fmtPct(posShare, 0)} sub="longs paying shorts" />
      </div>
      <Summary lines={[
        `Major coins average ${fmtPct(avg, 4)} per 8 hours (${fmtPct(ann(avg), 1)} annualised). ${avg > 0.0003 ? 'That is high: traders are paying a lot to stay long — a sign of crowded bullish bets, which sometimes precede sharp drops.' : avg < 0 ? 'Negative: shorts are paying longs, meaning bearish positioning dominates.' : 'That is a normal, mildly positive level.'}`,
        cur ? `${sel}: ${cur.rate >= 0 ? 'longs pay shorts' : 'shorts pay longs'} ${fmtPct(Math.abs(cur.rate), 4)} every 8 hours; on a $10,000 position that's ${fmtMoney(Math.abs(cur.rate) * 10000)} per payment.` : '',
      ]} />
      <ChartBox title={`${sel} funding history (% per 8h)`} info="funding-rate" height={170} name={`funding-${sel}`}>
        {hist.data ? (
          <ResponsiveContainer>
            <BarChart data={h}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="t" {...RC.axis} minTickGap={30} />
              <YAxis {...RC.axis} width={50} tickFormatter={(v) => `${v.toFixed(3)}%`} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(4)}%`} />
              <ReferenceLine y={0.01} stroke="#7d8a99" strokeDasharray="3 3" label={{ value: 'baseline 0.01%', fill: '#7d8a99', fontSize: 9, position: 'insideTopRight' }} />
              <Bar dataKey="r" isAnimationActive={false}>{h.map((x, i) => <Cell key={i} fill={x.r >= 0 ? '#22c55e' : '#ef4444'} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : hist.error ? <DataState error={hist.error} onRetry={hist.reload} /> : <Skeleton rows={5} />}
      </ChartBox>
      <DataTable csvName="funding-rates" rows={rows} rowKey={(r) => r.sym} initialSort="rate" initialDir="desc" maxHeight={320}
        rowClass={(r) => (r.sym === sel ? 'bg-accent/10' : '')}
        columns={[
          { key: 'sym', label: 'Coin', align: 'left', value: (r) => r.sym, render: (r) => <button className="num text-accent hover:underline" onClick={() => setSel(r.sym)} onDoubleClick={() => useWorkspace.getState().openFunction('GP', { symbol: r.sym, kind: 'crypto' })}>{r.sym}</button> },
          { key: 'rate', label: 'Funding / 8h', info: 'funding-rate', value: (r) => r.rate, render: (r) => <span className={`num ${signClass(r.rate)}`}>{fmtPct(r.rate, 4)}</span> },
          { key: 'ann', label: 'Annualised', value: (r) => ann(r.rate), render: (r) => <span className={`num ${signClass(r.rate)}`}>{fmtPct(ann(r.rate), 1)}</span> },
          { key: 'mark', label: 'Mark', info: 'mark-price', value: (r) => r.mark, render: (r) => <span className="num">{fmtPrice(r.mark)}</span> },
          { key: 'basis', label: 'Mark vs index', value: (r) => r.basis, render: (r) => <span className={`num ${signClass(r.basis)}`}>{fmtPct(r.basis, 3, true)}</span> },
          { key: 'next', label: 'Next payment', value: (r) => r.next, render: (r) => <span className="num text-muted">{new Date(r.next).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span> },
        ]} />
      <LearnNote title="What is funding?">A perpetual future never expires, so exchanges keep its price near the real coin with periodic payments between longs and shorts. If the future trades above spot, longs pay shorts (positive funding); if below, shorts pay longs. Extreme funding shows one-sided, leveraged positioning.</LearnNote>
    </div>
  );
}
