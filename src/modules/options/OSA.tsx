/**
 * OSA — option strategy analyzer: build multi-leg positions from templates,
 * see payoff at expiry and P&L before expiry, max profit/loss, breakevens
 * and the position's net Greeks.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useSettings } from '../../store/settings';
import { useData } from '../../lib/data/useData';
import { getQuote } from '../../lib/data/market';
import { bsPrice } from '../../lib/quant/options';
import { STRATEGY_TEMPLATES, analyzeStrategy, strategyGreeks, strategyPayoff, strategyPnlAt, type Leg } from '../../lib/quant/strategies';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Section, Btn, Stat, Select, NumInput } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { fmtPct, fmtPrice, isNum } from '../../lib/format';
import { useSec } from '../shared';
import { modelIv, strikeStep } from './chain';

const MULT = 100; // one US equity option contract covers 100 shares

export default function OSA() {
  const sec = useSec();
  const r = useSettings((s) => s.riskFreeRate);
  const quote = useData(`quote:${sec.kind}:${sec.symbol}`, () => getQuote(sec), { maxAgeMs: 60_000 });
  const spot = quote.data?.data.price ?? 100;
  const [tpl, setTpl] = useParam<string>('tpl', 'bull_call_spread');
  const [legsP, setLegsP] = useParam<Leg[] | null>('legs', null);
  const [S0, setS0] = useParam<number | null>('spot', null);
  const [days, setDays] = useParam<number>('days', 30);
  const [baseIv, setBaseIv] = useParam<number>('iv', 0.3);
  const [fwd, setFwd] = useParam<number>('fwd', 0);
  const [ivShift, setIvShift] = useParam<number>('ivshift', 0);
  const S = S0 ?? +spot.toFixed(2);

  /** Price each option leg with Black-Scholes using a skewed IV, so templates start with realistic premiums. */
  const build = (id: string, s = S, d = days, iv = baseIv): Leg[] => {
    const t = STRATEGY_TEMPLATES.find((x) => x.id === id)!;
    const step = strikeStep(s);
    const width = Math.max(step, Math.round((s * 0.05) / step) * step);
    return t.build(Math.round(s / step) * step, width).map((l) => {
      if (l.kind === 'stock') return { ...l, premium: s };
      const T = d / 365, sig = modelIv(iv, s, l.strike!, T);
      return { ...l, days: d, iv: +sig.toFixed(4), premium: +bsPrice({ S: s, K: l.strike!, T, r, sigma: sig, type: l.type! }).toFixed(2) };
    });
  };
  const legs = legsP ?? build(tpl);
  const t = STRATEGY_TEMPLATES.find((x) => x.id === tpl);
  const setLeg = (i: number, p: Partial<Leg>) => setLegsP(legs.map((l, j) => (j === i ? { ...l, ...p } : l)));

  const an = useMemo(() => analyzeStrategy(legs, S), [JSON.stringify(legs), S]); // eslint-disable-line react-hooks/exhaustive-deps
  const greeks = useMemo(() => strategyGreeks(legs, S, r), [JSON.stringify(legs), S, r]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxDays = Math.max(1, ...legs.map((l) => l.days ?? 0));
  const data = useMemo(() => {
    const strikes = legs.filter((l) => l.strike).map((l) => l.strike!);
    const lo = Math.min(S, ...strikes) * 0.8, hi = Math.max(S, ...strikes) * 1.2;
    return Array.from({ length: 121 }, (_, i) => {
      const s = lo + ((hi - lo) * i) / 120;
      const e = strategyPayoff(legs, s) * MULT;
      return { s: +s.toFixed(2), Expiry: e, profit: e > 0 ? e : 0, loss: e < 0 ? e : 0, Today: strategyPnlAt(legs, s, 0, r, 0, ivShift) * MULT, [`In ${fwd}d`]: fwd > 0 ? strategyPnlAt(legs, s, fwd, r, 0, ivShift) * MULT : undefined };
    });
  }, [JSON.stringify(legs), S, r, fwd, ivShift]); // eslint-disable-line react-hooks/exhaustive-deps

  const money = (x: number) => (x === Infinity ? 'Unlimited' : x === -Infinity ? 'Unlimited' : fmtPrice(x * MULT));
  const debit = an.netPremium > 0;

  return (
    <div className="p-2 space-y-2">
      <div className="flex flex-wrap gap-1">
        {STRATEGY_TEMPLATES.map((x) => <Btn key={x.id} size="xs" variant={tpl === x.id && !legsP ? 'primary' : 'default'} onClick={() => { setTpl(x.id); setLegsP(null); }}>{x.name}</Btn>)}
      </div>
      {t && (
        <div className="border border-line rounded p-2 grid sm:grid-cols-4 gap-2 text-[11px]">
          <div><div className="text-[10px] uppercase text-muted">Outlook</div><div className="text-accent">{t.outlook}</div></div>
          <div><div className="text-[10px] uppercase text-muted">When to use</div><div>{t.whenToUse}</div></div>
          <div><div className="text-[10px] uppercase text-muted">Max profit</div><div className="text-up">{t.maxProfit}</div></div>
          <div><div className="text-[10px] uppercase text-muted">Max loss</div><div className="text-down">{t.maxLoss}</div></div>
        </div>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 border border-line rounded p-2">
        <Stat label={debit ? 'Net debit (cost)' : 'Net credit (received)'} info="debit-credit" value={fmtPrice(Math.abs(an.netPremium) * MULT)} />
        <Stat label="Max profit" info="max-profit" value={money(an.maxProfit)} valueClass="text-up" />
        <Stat label="Max loss" info="max-profit" value={money(an.maxLoss)} valueClass="text-down" />
        <Stat label="Breakeven(s)" info="breakeven" value={an.breakevens.length ? an.breakevens.map((b) => b.toFixed(2)).join(' / ') : '—'} />
        <Stat label="Net Greeks (×100)" info="greeks" value={`Δ ${(greeks.delta * MULT).toFixed(1)}`} sub={`Γ ${(greeks.gamma * MULT).toFixed(2)} · ν ${(greeks.vega * MULT).toFixed(1)} · θ ${(greeks.theta * MULT).toFixed(2)}/day`} />
      </div>
      <Summary lines={[
        `You ${debit ? 'pay' : 'receive'} ${fmtPrice(Math.abs(an.netPremium) * MULT)} to open this position (per 1 contract = 100 shares).`,
        `At expiry you make at most ${money(an.maxProfit)} and lose at most ${money(an.maxLoss)}${an.breakevens.length ? `; you break even at ${an.breakevens.map((b) => fmtPrice(b)).join(' and ')} (${an.breakevens.map((b) => fmtPct(b / S - 1, 1, true)).join(' / ')} from today).` : '.'}`,
        `Each day that passes ${greeks.theta * MULT >= 0 ? 'earns' : 'costs'} about ${fmtPrice(Math.abs(greeks.theta * MULT))} from time decay; a 1-point rise in volatility ${greeks.vega >= 0 ? 'adds' : 'subtracts'} ${fmtPrice(Math.abs(greeks.vega * MULT))}.`,
      ]} />
      <ChartBox title="P&L per contract vs underlying price" info="payoff-diagram" height={240} name={`osa-${tpl}`}
        right={<span className="flex items-center gap-2 text-[10px] text-muted">
          <label className="flex items-center gap-1">Days forward <input type="range" min={0} max={maxDays} value={fwd} onChange={(e) => setFwd(+e.target.value)} /> <span className="num w-6">{fwd}</span></label>
          <label className="flex items-center gap-1">IV shift <input type="range" min={-0.2} max={0.2} step={0.01} value={ivShift} onChange={(e) => setIvShift(+e.target.value)} /> <span className="num w-10">{ivShift >= 0 ? '+' : ''}{(ivShift * 100).toFixed(0)}pt</span></label>
        </span>}>
        <ResponsiveContainer>
          <ComposedChart data={data}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis dataKey="s" type="number" domain={['dataMin', 'dataMax']} {...RC.axis} tickFormatter={(v) => v.toFixed(0)} />
            <YAxis {...RC.axis} width={52} tickFormatter={(v) => `$${v.toFixed(0)}`} />
            <Tooltip {...RC.tooltip} formatter={(v: number, n: string) => (n === 'profit' || n === 'loss' ? [null, null] : [fmtPrice(v), n]) as never} labelFormatter={(v) => `Underlying ${fmtPrice(v as number)}`} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <ReferenceLine y={0} stroke="#4b5a6a" />
            <ReferenceLine x={S} stroke={RC.colors[0]} strokeDasharray="3 3" label={{ value: 'now', fill: RC.colors[0], fontSize: 10, position: 'top' }} />
            {an.breakevens.map((b) => <ReferenceLine key={b} x={b} stroke="#a1a1aa" strokeDasharray="2 4" />)}
            <Area dataKey="profit" stroke="none" fill="rgba(77,163,255,0.15)" legendType="none" isAnimationActive={false} />
            <Area dataKey="loss" stroke="none" fill="rgba(244,63,94,0.15)" legendType="none" isAnimationActive={false} />
            <Line dataKey="Expiry" stroke={RC.colors[0]} dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line dataKey="Today" stroke={RC.colors[1]} dot={false} strokeWidth={1.5} isAnimationActive={false} />
            {fwd > 0 && <Line dataKey={`In ${fwd}d`} stroke={RC.colors[2]} dot={false} strokeWidth={1.5} strokeDasharray="5 3" isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </ChartBox>
      <Section title="Legs (edit anything)" right={<span className="flex gap-1" data-no-export="true">
        <Btn size="xs" onClick={() => setLegsP([...legs, { kind: 'option', type: 'call', qty: 1, strike: Math.round(S), days, iv: baseIv, premium: +bsPrice({ S, K: Math.round(S), T: days / 365, r, sigma: baseIv, type: 'call' }).toFixed(2) }])}>+ Option</Btn>
        <Btn size="xs" onClick={() => setLegsP([...legs, { kind: 'stock', qty: 1, premium: S }])}>+ Stock</Btn>
      </span>}>
        <div className="grid grid-cols-4 gap-2 mb-2">
          <label className="text-[10px] text-muted uppercase">Underlying price<NumInput value={S} digits={2} onChange={(v) => { setS0(v); setLegsP(build(tpl, v)); }} /></label>
          <label className="text-[10px] text-muted uppercase">Days to expiry<NumInput value={days} onChange={(v) => { setDays(v); setLegsP(build(tpl, S, v)); }} /></label>
          <label className="text-[10px] text-muted uppercase flex flex-col">At-the-money IV<NumInput pct value={baseIv} onChange={(v) => { setBaseIv(v); setLegsP(build(tpl, S, days, v)); }} /></label>
          <div className="flex items-end"><Btn size="xs" onClick={() => { setS0(null); setLegsP(null); }}>Reset to live price</Btn></div>
        </div>
        <table className="w-full text-[11px]">
          <thead className="text-[10px] uppercase text-muted"><tr><th className="text-left font-normal">Leg</th><th className="font-normal">Qty (+buy/−sell)</th><th className="font-normal">Strike</th><th className="font-normal">Days</th><th className="font-normal">IV</th><th className="font-normal">Premium / share</th><th /></tr></thead>
          <tbody>
            {legs.map((l, i) => (
              <tr key={i} className="border-t border-line/40">
                <td className="py-0.5">{l.kind === 'stock' ? <span className="text-zinc-300">Stock</span> : <Select value={l.type!} onChange={(v) => setLeg(i, { type: v })} options={[{ value: 'call', label: 'Call' }, { value: 'put', label: 'Put' }]} />}</td>
                <td><NumInput value={l.qty} onChange={(v) => setLeg(i, { qty: v })} /></td>
                <td>{l.kind === 'option' ? <NumInput value={l.strike!} digits={2} onChange={(v) => setLeg(i, { strike: v })} /> : <span className="text-muted">—</span>}</td>
                <td>{l.kind === 'option' ? <NumInput value={l.days!} onChange={(v) => setLeg(i, { days: v })} /> : <span className="text-muted">—</span>}</td>
                <td>{l.kind === 'option' ? <NumInput pct value={l.iv!} onChange={(v) => setLeg(i, { iv: v })} /> : <span className="text-muted">—</span>}</td>
                <td><NumInput value={l.premium} digits={2} step={0.05} onChange={(v) => setLeg(i, { premium: v })} /></td>
                <td><button className="text-muted hover:text-down px-1" onClick={() => setLegsP(legs.filter((_, j) => j !== i))}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[10px] text-muted mt-1">Premiums start at Black-Scholes model values (with a typical skew) <Info id="contract-multiplier" /> — overwrite them with real quotes from OMON. Stock "premium" is your purchase price.</p>
      </Section>
      {isNum(an.maxProfit) && <LearnNote title="Reading the chart">The <b>orange</b> line is the P&L on expiry day; the <b>cyan</b> line is what the position is worth right now if the price jumped there instantly. The gap between them is time value — it shrinks as expiry approaches (move the “days forward” slider). The <b>IV shift</b> slider shows how a change in volatility alone moves the value.</LearnNote>}
    </div>
  );
}
