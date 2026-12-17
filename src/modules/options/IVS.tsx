/**
 * IVS — implied volatility smile (by strike), term structure (by expiry)
 * and surface (strike × expiry heatmap), computed from the chain.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useSettings } from '../../store/settings';
import { Summary, LearnNote } from '../../components/learn';
import { Section, Select } from '../../components/ui';
import { DataState, Skeleton } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { fmtPct, isNum } from '../../lib/format';
import { useSec } from '../shared';
import { useChain } from './chain';
import { ChainSource } from './ChainSource';

const MONEY = [0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2];

export default function IVS() {
  const sec = useSec();
  const r = useSettings((s) => s.riskFreeRate);
  const res = useChain(sec.symbol, sec.kind, r);
  const [exp, setExp] = useParam<string>('expiry', '');
  const chain = res.chain;
  const expiries = useMemo(() => [...new Set(chain?.quotes.map((q) => q.expiry) ?? [])].sort().filter((e) => Date.parse(e) > Date.now()), [chain]);

  const model = useMemo(() => {
    if (!chain) return null;
    const S = chain.spot;
    /**
     * Use out-of-the-money options for the smile (puts below spot, calls above):
     * they are the most traded and their IVs are the cleanest.
     */
    const otmIv = (e: string) => chain.quotes.filter((q) => q.expiry === e && q.iv && q.iv > 0.01 && q.iv < 5 && ((q.type === 'put' && q.strike <= S) || (q.type === 'call' && q.strike >= S))).sort((a, b) => a.strike - b.strike);
    const ivAt = (e: string, k: number) => {
      const pts = otmIv(e);
      if (pts.length < 2) return undefined;
      if (k <= pts[0].strike) return k >= pts[0].strike * 0.97 ? pts[0].iv : undefined;
      for (let i = 1; i < pts.length; i++) if (k <= pts[i].strike) { const w = (k - pts[i - 1].strike) / (pts[i].strike - pts[i - 1].strike); return pts[i - 1].iv! + w * (pts[i].iv! - pts[i - 1].iv!); }
      return k <= pts[pts.length - 1].strike * 1.03 ? pts[pts.length - 1].iv : undefined;
    };
    const term = expiries.map((e) => ({ e, days: Math.round((Date.parse(e) - Date.now()) / 864e5), atm: ivAt(e, S) })).filter((x) => isNum(x.atm));
    const surface = expiries.map((e) => ({ e, row: MONEY.map((m) => ivAt(e, S * m)) }));
    return { S, otmIv, ivAt, term, surface };
  }, [chain, expiries]);

  if (!chain || !model) return res.error ? <DataState error={res.error} onRetry={res.reload} what="underlying price" /> : <div className="p-2"><Skeleton rows={10} /></div>;
  const expiry = expiries.includes(exp) ? exp : expiries.find((e) => Date.parse(e) - Date.now() > 20 * 864e5) ?? expiries[0];
  const S = model.S;
  const smile = chain.quotes.filter((q) => q.expiry === expiry && q.iv && q.iv < 5).reduce<Record<number, { k: number; Calls?: number; Puts?: number }>>((acc, q) => {
    const row = acc[q.strike] ?? { k: q.strike };
    if (q.type === 'call') row.Calls = q.iv! * 100; else row.Puts = q.iv! * 100;
    acc[q.strike] = row; return acc;
  }, {});
  const smileData = Object.values(smile).sort((a, b) => a.k - b.k);
  const ivDown = model.ivAt(expiry, S * 0.9), ivAtm = model.ivAt(expiry, S), ivUp = model.ivAt(expiry, S * 1.1);
  const skew = isNum(ivDown) && isNum(ivUp) ? ivDown - ivUp : undefined;
  const t0 = model.term[0]?.atm, tN = model.term[model.term.length - 1]?.atm;
  const all = model.surface.flatMap((r) => r.row).filter(isNum);
  const lo = Math.min(...all), hi = Math.max(...all);
  const heat = (v?: number) => { if (!isNum(v)) return undefined; const x = (v - lo) / (hi - lo || 1); return `rgba(${Math.round(40 + 215 * x)}, ${Math.round(120 + 60 * (1 - x))}, ${Math.round(220 * (1 - x))}, 0.55)`; };

  return (
    <div className="p-2 space-y-2">
      <ChainSource symbol={sec.symbol} res={res} />
      <Summary lines={[
        isNum(skew) ? `For ${expiry}, a 10%-below-spot put trades at ${fmtPct(ivDown, 1)} implied vol vs ${fmtPct(ivUp, 1)} for a 10%-above call — a ${skew > 0.01 ? 'downside skew: traders pay extra for crash protection (normal for stocks)' : skew < -0.01 ? 'upside skew: calls are bid, typical of assets prone to sharp rallies' : 'fairly flat smile'}.` : 'Not enough strikes to measure skew.',
        isNum(t0) && isNum(tN) ? `Term structure: near-dated ATM vol ${fmtPct(t0, 1)} vs ${fmtPct(tN, 1)} further out — ${t0 > tN + 0.01 ? 'inverted, the market expects turbulence soon (an event or stress)' : tN > t0 + 0.01 ? 'upward-sloping, the calm/normal state' : 'flat'}.` : '',
        isNum(ivAtm) && isNum(res.hv) ? `ATM implied vol ${fmtPct(ivAtm, 1)} vs 3-month realised ${fmtPct(res.hv, 1)}.` : '',
      ]} />
      <div className="grid lg:grid-cols-2 gap-2">
        <ChartBox title={<span className="inline-flex gap-1 items-center">Smile · <Select value={expiry} onChange={setExp} options={expiries.map((e) => ({ value: e, label: e }))} /></span>} info="iv-smile" height={220} name={`smile-${sec.symbol}`}>
          <ResponsiveContainer>
            <LineChart data={smileData}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="k" type="number" domain={['dataMin', 'dataMax']} {...RC.axis} />
              <YAxis {...RC.axis} unit="%" width={40} domain={['auto', 'auto']} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(1)}%`} labelFormatter={(v) => `Strike ${v}`} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <ReferenceLine x={S} stroke={RC.colors[0]} strokeDasharray="3 3" label={{ value: 'spot', fill: RC.colors[0], fontSize: 10, position: 'top' }} />
              <Line dataKey="Puts" stroke={RC.colors[2]} dot={{ r: 1.5 }} strokeWidth={1.5} connectNulls />
              <Line dataKey="Calls" stroke={RC.colors[1]} dot={{ r: 1.5 }} strokeWidth={1.5} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </ChartBox>
        <ChartBox title="Term structure (at-the-money IV by expiry)" info="iv-surface" height={220} name={`term-${sec.symbol}`}>
          <ResponsiveContainer>
            <LineChart data={model.term.map((t) => ({ d: t.days, IV: t.atm! * 100 }))}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="d" {...RC.axis} unit="d" />
              <YAxis {...RC.axis} unit="%" width={40} domain={['auto', 'auto']} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(1)}%`} labelFormatter={(v) => `${v} days`} />
              <Line dataKey="IV" stroke={RC.colors[0]} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>
      <Section title="Volatility surface (implied vol by strike as % of spot × expiry)" info="iv-surface">
        <div className="overflow-auto">
          <table className="w-full text-[11px] num">
            <thead><tr><th className="text-left text-muted font-normal px-1">Expiry</th>{MONEY.map((m) => <th key={m} className={`px-1 text-right font-normal ${m === 1 ? 'text-accent' : 'text-muted'}`}>{(m * 100).toFixed(0)}%</th>)}</tr></thead>
            <tbody>{model.surface.map((r) => (
              <tr key={r.e}><td className="px-1 text-muted">{r.e}</td>{r.row.map((v, i) => <td key={i} className="px-1 text-right" style={{ background: heat(v) }}>{isNum(v) ? (v * 100).toFixed(1) : '·'}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
        <p className="text-[10px] text-muted mt-1">Blue = low IV, red = high IV. 100% = at the money. Built from out-of-the-money options, linearly interpolated.</p>
      </Section>
      <LearnNote title="Why isn't volatility flat?">Black-Scholes assumes one volatility for every strike. Real markets disagree: crashes happen more often than a bell curve predicts, so low-strike puts cost more — the <b>skew</b>. Comparing implied vol across expiries (<b>term structure</b>) shows when the market expects turbulence, e.g. a spike around an earnings date.</LearnNote>
    </div>
  );
}
