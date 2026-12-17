/**
 * OV — option valuation: Black-Scholes and a binomial tree, every Greek with
 * a plain-English reading, an implied-volatility solver and the full math.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useSettings } from '../../store/settings';
import { useData } from '../../lib/data/useData';
import { getQuote } from '../../lib/data/market';
import { bsPrice, bsGreeks, bsWithSteps, binomialPrice, impliedVol, putCallParityGap } from '../../lib/quant/options';
import { Summary, LearnNote, Steps, Info } from '../../components/learn';
import { Section, Field, NumInput, Tabs, Stat, Toggle, Select } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { fmtPct, fmtPrice, isNum } from '../../lib/format';
import { useSec } from '../shared';

interface In { S: number; K: number; days: number; iv: number; r?: number; q: number; type: 'call' | 'put'; market?: number; american: boolean; steps: number }

export default function OV() {
  const sec = useSec();
  const rf = useSettings((s) => s.riskFreeRate);
  const quote = useData(`quote:${sec.kind}:${sec.symbol}`, () => getQuote(sec), { maxAgeMs: 60_000 });
  const [saved, setSaved] = useParam<Partial<In>>('inputs', {});
  const [greekChart, setGreekChart] = useParam<'delta' | 'gamma' | 'vega' | 'theta'>('gchart', 'delta');
  const spot = quote.data?.data.price ?? 100;
  const a: In = { S: +spot.toFixed(2), K: Math.round(spot), days: 30, iv: 0.25, q: 0, type: 'call', american: false, steps: 200, ...saved };
  const r = a.r ?? rf;
  const set = (p: Partial<In>) => setSaved({ ...a, ...p });
  const T = Math.max(a.days, 0.0001) / 365;
  const inp = { S: a.S, K: a.K, T, r, sigma: a.iv, q: a.q, type: a.type };
  const { greeks, steps } = useMemo(() => bsWithSteps(inp), [JSON.stringify(inp)]); // eslint-disable-line react-hooks/exhaustive-deps
  const binE = useMemo(() => binomialPrice({ ...inp, steps: a.steps }), [JSON.stringify(inp), a.steps]); // eslint-disable-line react-hooks/exhaustive-deps
  const binA = useMemo(() => binomialPrice({ ...inp, steps: a.steps, american: true }), [JSON.stringify(inp), a.steps]); // eslint-disable-line react-hooks/exhaustive-deps
  const solvedIv = isNum(a.market) && a.market > 0 ? impliedVol(a.market, { S: a.S, K: a.K, T, r, q: a.q, type: a.type }) : undefined;
  const other = bsPrice({ ...inp, type: a.type === 'call' ? 'put' : 'call' });
  const parity = putCallParityGap(a.type === 'call' ? greeks.price : other, a.type === 'call' ? other : greeks.price, a.S, a.K, T, r, a.q);
  const intrinsic = a.type === 'call' ? Math.max(a.S - a.K, 0) : Math.max(a.K - a.S, 0);
  const money = Math.abs(a.S - a.K) / a.S < 0.01 ? 'at the money' : (a.type === 'call') === a.S > a.K ? 'in the money' : 'out of the money';

  const curve = useMemo(() => {
    const out = [];
    for (let i = 0; i <= 80; i++) {
      const s = a.S * (0.6 + (0.8 * i) / 80);
      const g = bsGreeks({ ...inp, S: s });
      out.push({ s: +s.toFixed(2), Today: g.price, Expiry: a.type === 'call' ? Math.max(s - a.K, 0) : Math.max(a.K - s, 0), delta: g.delta, gamma: g.gamma, vega: g.vega, theta: g.theta });
    }
    return out;
  }, [JSON.stringify(inp)]); // eslint-disable-line react-hooks/exhaustive-deps

  const G = [
    { k: 'delta', label: 'Delta', v: greeks.delta.toFixed(4), read: `Option moves about ${fmtPrice(Math.abs(greeks.delta))} for each $1 move in ${sec.symbol}${a.type === 'put' ? ' (in the opposite direction)' : ''}. Also a rough ${fmtPct(Math.abs(greeks.delta), 0)} chance of finishing in the money.` },
    { k: 'gamma', label: 'Gamma', v: greeks.gamma.toFixed(4), read: `Delta changes by ${greeks.gamma.toFixed(4)} per $1 move — highest near the strike and close to expiry.` },
    { k: 'vega', label: 'Vega', v: greeks.vega.toFixed(4), read: `If implied volatility rises 1 point (e.g. 25%→26%) the option gains ${fmtPrice(greeks.vega)}.` },
    { k: 'theta', label: 'Theta', v: greeks.theta.toFixed(4), read: `Loses about ${fmtPrice(Math.abs(greeks.theta))} a day from time decay, all else equal.` },
    { k: 'rho', label: 'Rho', v: greeks.rho.toFixed(4), read: `A 1-point rise in interest rates changes the price by ${fmtPrice(greeks.rho)}.` },
  ];

  return (
    <div className="p-2 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-line rounded p-2">
        <Stat label="Black-Scholes" info="black-scholes" value={fmtPrice(greeks.price)} valueClass="text-accent text-[16px]" />
        <Stat label={`Binomial (${a.steps} steps)`} info="binomial" value={fmtPrice(binE)} sub={`American: ${fmtPrice(binA)}`} />
        <Stat label="Intrinsic / time value" info="time-value" value={`${fmtPrice(intrinsic)} / ${fmtPrice(greeks.price - intrinsic)}`} />
        <Stat label="Implied vol from price" info="implied-volatility" value={isNum(solvedIv) ? fmtPct(solvedIv, 2) : '—'} sub={isNum(a.market) ? `market ${fmtPrice(a.market)}` : 'enter a market price'} />
      </div>
      <Summary lines={[
        `A ${a.days}-day ${a.type} on ${sec.symbol} with strike ${a.K} is ${money}. At ${fmtPct(a.iv, 0)} volatility it is worth ${fmtPrice(greeks.price)} per share (${fmtPrice(greeks.price * 100)} per 100-share contract).`,
        `${fmtPct(greeks.price > 0 ? (greeks.price - intrinsic) / greeks.price : 0, 0)} of the price is time value, which decays to zero by expiry.`,
        a.american && binA - binE > 0.005 ? `Early exercise is worth ${fmtPrice(binA - binE)} here (American > European) — typical for deep in-the-money puts or calls before a dividend.` : '',
        isNum(solvedIv) ? `The market price ${fmtPrice(a.market)} implies ${fmtPct(solvedIv, 1)} volatility — ${solvedIv > a.iv ? 'more' : 'less'} than the ${fmtPct(a.iv, 1)} you assumed.` : '',
      ]} />
      <div className="grid lg:grid-cols-[270px_1fr] gap-2">
        <Section title="Inputs">
          <div className="space-y-2">
            <Tabs value={a.type} onChange={(v) => set({ type: v })} options={[{ value: 'call', label: 'Call' }, { value: 'put', label: 'Put' }]} />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Underlying price S"><NumInput value={a.S} step={0.5} digits={2} onChange={(v) => set({ S: v })} /></Field>
              <Field label="Strike K" info="strike"><NumInput value={a.K} step={1} digits={2} onChange={(v) => set({ K: v })} /></Field>
              <Field label="Days to expiry" info="expiry"><NumInput value={a.days} min={0} onChange={(v) => set({ days: Math.max(0, v) })} /></Field>
              <Field label="Volatility σ" info="implied-volatility"><NumInput pct value={a.iv} onChange={(v) => set({ iv: Math.max(0.001, v) })} /></Field>
              <Field label="Risk-free rate" info="risk-free-rate"><NumInput pct value={r} onChange={(v) => set({ r: v })} /></Field>
              <Field label="Dividend yield q" info="dividend-yield"><NumInput pct value={a.q} onChange={(v) => set({ q: v })} /></Field>
              <Field label="Market price (for IV)" hint="optional"><input type="number" step={0.05} className="w-full bg-ink border border-line rounded px-1.5 py-0.5 num text-[12px]" value={a.market ?? ''} onChange={(e) => { const v = parseFloat(e.target.value); set({ market: Number.isFinite(v) ? v : undefined }); }} /></Field>
              <Field label="Binomial steps" info="binomial"><NumInput value={a.steps} min={10} max={2000} onChange={(v) => set({ steps: Math.round(Math.min(2000, Math.max(10, v))) })} /></Field>
            </div>
            <div className="flex items-center gap-1"><Toggle checked={a.american} onChange={(v) => set({ american: v })} label="Show American early-exercise value" /><Info id="american-option" /></div>
            <button className="text-[10px] text-muted hover:text-accent" onClick={() => setSaved({})}>Reset to live price</button>
            <div className="text-[10px] text-muted">Put-call parity check: gap {parity.toFixed(6)} (≈0 means BS call and put are consistent) <Info id="put-call-parity" /></div>
          </div>
        </Section>
        <div className="space-y-2 min-w-0">
          <Section title="The Greeks" info="greeks">
            <div className="divide-y divide-line/50">
              {G.map((g) => <div key={g.k} className="py-1 grid grid-cols-[80px_80px_1fr] gap-2 items-baseline"><span className="flex items-center gap-1 text-zinc-200">{g.label}<Info id={g.k} /></span><span className="num text-accent text-right">{g.v}</span><span className="text-[11px] text-zinc-400">{g.read}</span></div>)}
            </div>
          </Section>
          <div className="grid md:grid-cols-2 gap-2">
            <ChartBox title="Value vs underlying price" info="payoff-diagram" height={190} name="ov-value">
              <ResponsiveContainer>
                <LineChart data={curve}>
                  <CartesianGrid stroke={RC.grid} />
                  <XAxis dataKey="s" {...RC.axis} type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => v.toFixed(0)} />
                  <YAxis {...RC.axis} width={40} />
                  <Tooltip {...RC.tooltip} formatter={(v: number) => fmtPrice(v)} labelFormatter={(v) => `Price ${fmtPrice(v as number)}`} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <ReferenceLine x={a.K} stroke="#7d8a99" strokeDasharray="3 3" />
                  <ReferenceLine x={a.S} stroke={RC.colors[0]} strokeDasharray="3 3" />
                  <Line dataKey="Today" stroke={RC.colors[1]} dot={false} strokeWidth={2} />
                  <Line dataKey="Expiry" stroke={RC.colors[0]} dot={false} strokeWidth={1.5} />
                </LineChart>
              </ResponsiveContainer>
            </ChartBox>
            <ChartBox title={<span className="inline-flex gap-1 items-center">Greek vs price <Select value={greekChart} onChange={setGreekChart} options={[{ value: 'delta', label: 'Delta' }, { value: 'gamma', label: 'Gamma' }, { value: 'vega', label: 'Vega' }, { value: 'theta', label: 'Theta' }]} /></span>} info={greekChart} height={190} name="ov-greek">
              <ResponsiveContainer>
                <LineChart data={curve}>
                  <CartesianGrid stroke={RC.grid} />
                  <XAxis dataKey="s" {...RC.axis} type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => v.toFixed(0)} />
                  <YAxis {...RC.axis} width={44} tickFormatter={(v) => v.toFixed(3)} />
                  <Tooltip {...RC.tooltip} formatter={(v: number) => v.toFixed(4)} labelFormatter={(v) => `Price ${fmtPrice(v as number)}`} />
                  <ReferenceLine x={a.S} stroke={RC.colors[0]} strokeDasharray="3 3" />
                  <Line dataKey={greekChart} stroke={RC.colors[2]} dot={false} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </ChartBox>
          </div>
        </div>
      </div>
      <Steps steps={steps} title="Black-Scholes step by step" />
      <LearnNote title="Black-Scholes in one paragraph">The model prices an option as the expected payoff in a world where the stock's returns are normally distributed with volatility σ, discounted at the risk-free rate. Everything is observable except σ — which is why traders quote options in <b>implied volatility</b>. The binomial tree reaches the same answer by stepping the price up or down many times, and can also handle early exercise (American options).</LearnNote>
    </div>
  );
}
