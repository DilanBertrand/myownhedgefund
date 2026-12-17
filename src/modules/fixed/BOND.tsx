/**
 * BOND — bond calculator: price ↔ yield, accrued interest from real dates,
 * Macaulay/modified duration, convexity, DV01 and rate-shock scenarios.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceDot } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { bondPrice, bondYield, bondRisk, bondSteps, bondSchedule, priceChangeEstimate, accruedInterest, yearsFromDates, type DayCount } from '../../lib/quant/bonds';
import { Summary, LearnNote, Steps, Info } from '../../components/learn';
import { Section, Field, NumInput, Tabs, Stat, Select, Input } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { fmtNum, fmtPct, isNum, signClass } from '../../lib/format';
import { isoDate } from '../../lib/data/util';

interface B { face: number; coupon: number; freq: number; mode: 'dates' | 'years'; years: number; settle: string; maturity: string; dc: DayCount; solve: 'price' | 'yield'; ytm: number; price: number }

export default function BOND() {
  const today = isoDate(new Date());
  const tenY = isoDate(new Date(Date.now() + 10 * 365.25 * 864e5));
  const [p, setP] = useParam<Partial<B>>('bond', {});
  const b: B = { face: 100, coupon: 0.045, freq: 2, mode: 'dates', years: 10, settle: today, maturity: tenY, dc: 'ACT/ACT', solve: 'price', ytm: 0.042, price: 102, ...p };
  const set = (x: Partial<B>) => setP({ ...b, ...x });

  const sd = new Date(b.settle + 'T00:00:00Z'), md = new Date(b.maturity + 'T00:00:00Z');
  const datesOk = b.mode === 'years' || (Number.isFinite(sd.getTime()) && Number.isFinite(md.getTime()) && md > sd);
  const years = b.mode === 'years' ? b.years : datesOk ? yearsFromDates(sd, md, b.freq, b.dc) : 1;
  const ai = b.mode === 'dates' && datesOk ? accruedInterest(b.face, b.coupon, b.freq, sd, md, b.dc) : undefined;
  const inp = { face: b.face, couponRate: b.coupon, years: Math.max(years, 1 / 365), freq: b.freq };
  const ytm = b.solve === 'price' ? b.ytm : bondYield(inp, b.price);
  const risk = useMemo(() => bondRisk(inp, ytm), [JSON.stringify(inp), ytm]); // eslint-disable-line react-hooks/exhaustive-deps
  const steps = useMemo(() => bondSteps(inp, ytm), [JSON.stringify(inp), ytm]); // eslint-disable-line react-hooks/exhaustive-deps
  const flows = useMemo(() => bondSchedule(inp, ytm).flows, [JSON.stringify(inp), ytm]); // eslint-disable-line react-hooks/exhaustive-deps

  const curve = useMemo(() => Array.from({ length: 61 }, (_, i) => {
    const yy = Math.max(0.0001, ytm - 0.03 + (0.06 * i) / 60);
    const dy = yy - ytm;
    return { y: +(yy * 100).toFixed(2), Actual: bondPrice(inp, yy).clean, 'Duration estimate': risk.clean * (1 - risk.modified * dy), 'Duration + convexity': risk.clean * (1 + priceChangeEstimate(risk, dy).totalPct) };
  }), [JSON.stringify(inp), ytm, risk]); // eslint-disable-line react-hooks/exhaustive-deps
  const shocks = [-200, -100, -50, -25, 25, 50, 100, 200].map((s) => {
    const dy = s / 10000;
    const act = bondPrice(inp, ytm + dy).dirty / risk.dirty - 1;
    const est = priceChangeEstimate(risk, dy);
    return { s, act, dur: est.durationPart, conv: est.totalPct };
  });
  const prem = risk.clean > b.face + 0.005 ? 'premium' : risk.clean < b.face - 0.005 ? 'discount' : 'par';

  return (
    <div className="p-2 space-y-2">
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 border border-line rounded p-2">
        <Stat label="Clean price" info="clean-dirty" value={fmtNum(risk.clean, 4)} valueClass="text-accent text-[15px]" />
        <Stat label="Yield to maturity" info="ytm" value={fmtPct(ytm, 3)} />
        <Stat label="Accrued interest" info="accrued-interest" value={fmtNum(ai?.accrued ?? risk.accrued, 4)} sub={ai ? `${ai.daysAccrued}/${ai.daysInPeriod} days` : undefined} />
        <Stat label="Mod. duration" info="duration" value={fmtNum(risk.modified, 3)} sub={`Macaulay ${fmtNum(risk.macaulay, 3)}y`} />
        <Stat label="Convexity" info="convexity" value={fmtNum(risk.convexity, 2)} />
        <Stat label="DV01" info="dv01" value={fmtNum(risk.dv01, 4)} sub={`per ${b.face} face`} />
      </div>
      <Summary lines={[
        `This bond trades at ${fmtNum(risk.clean, 2)} — a ${prem}${prem !== 'par' ? `, because its ${fmtPct(b.coupon, 2)} coupon is ${prem === 'premium' ? 'above' : 'below'} the ${fmtPct(ytm, 2)} yield the market demands` : ''}.`,
        `If yields rise by 1 percentage point, the price falls about ${fmtPct(risk.modified / 100, 1)}; a 1 basis-point (0.01%) rise costs ${fmtNum(risk.dv01, 4)} per ${b.face} of face value — about $${fmtNum((risk.dv01 / b.face) * 1e6, 0)} on a $1 million position.`,
        `Current yield (coupon ÷ price) is ${fmtPct(risk.currentYield, 2)}; the yield to maturity also counts the ${prem === 'discount' ? 'gain' : prem === 'premium' ? 'loss' : 'zero change'} from price converging to ${b.face} at maturity.`,
      ]} />
      <div className="grid lg:grid-cols-[280px_1fr] gap-2">
        <Section title="Bond terms">
          <div className="space-y-2">
            <Tabs value={b.solve} onChange={(v) => set(v === 'yield' ? { solve: v, price: +risk.clean.toFixed(4) } : { solve: v, ytm: +ytm.toFixed(6) })} options={[{ value: 'price', label: 'Yield → price' }, { value: 'yield', label: 'Price → yield' }]} />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Face value" info="face-value"><NumInput value={b.face} onChange={(v) => set({ face: v })} /></Field>
              <Field label="Coupon rate" info="coupon"><NumInput pct value={b.coupon} onChange={(v) => set({ coupon: v })} /></Field>
              <Field label="Coupons / year"><Select value={String(b.freq)} onChange={(v) => set({ freq: +v })} options={[{ value: '1', label: 'Annual (1)' }, { value: '2', label: 'Semi-annual (2)' }, { value: '4', label: 'Quarterly (4)' }, { value: '12', label: 'Monthly (12)' }]} /></Field>
              {b.solve === 'price' ? <Field label="Yield to maturity" info="ytm"><NumInput pct value={b.ytm} onChange={(v) => set({ ytm: v })} /></Field>
                : <Field label="Clean price" info="clean-dirty"><NumInput value={b.price} step={0.25} digits={4} onChange={(v) => set({ price: v })} /></Field>}
            </div>
            <Tabs value={b.mode} onChange={(v) => set({ mode: v })} options={[{ value: 'dates', label: 'Use dates' }, { value: 'years', label: 'Use years' }]} />
            {b.mode === 'dates' ? (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Settlement"><Input type="date" value={b.settle} onChange={(e) => set({ settle: e.target.value })} /></Field>
                <Field label="Maturity"><Input type="date" value={b.maturity} onChange={(e) => set({ maturity: e.target.value })} /></Field>
                <Field label="Day count" info="day-count"><Select value={b.dc} onChange={(v) => set({ dc: v })} options={['ACT/ACT', '30/360', 'ACT/360', 'ACT/365'].map((x) => ({ value: x as DayCount, label: x }))} /></Field>
                <div className="text-[10px] text-muted self-end">{ai ? <>Last coupon {isoDate(ai.prev)}<br />Next {isoDate(ai.next)} · {ai.remaining} left</> : 'Maturity must be after settlement'}</div>
              </div>
            ) : <Field label="Years to maturity"><NumInput value={b.years} step={0.25} onChange={(v) => set({ years: Math.max(0.01, v) })} /></Field>}
            <div className="text-[10px] text-muted">US Treasuries: semi-annual, ACT/ACT. Corporates: semi-annual, 30/360.</div>
          </div>
        </Section>
        <div className="space-y-2 min-w-0">
          <ChartBox title="Price vs yield: actual curve, duration line, duration + convexity" info="convexity" height={200} name="bond-price-yield">
            <ResponsiveContainer>
              <LineChart data={curve}>
                <CartesianGrid stroke={RC.grid} />
                <XAxis dataKey="y" {...RC.axis} unit="%" type="number" domain={['dataMin', 'dataMax']} />
                <YAxis {...RC.axis} width={44} domain={['auto', 'auto']} />
                <Tooltip {...RC.tooltip} formatter={(v: number) => fmtNum(v, 3)} labelFormatter={(v) => `Yield ${v}%`} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line dataKey="Actual" stroke={RC.colors[0]} dot={false} strokeWidth={2} />
                <Line dataKey="Duration estimate" stroke={RC.colors[1]} dot={false} strokeDasharray="4 3" />
                <Line dataKey="Duration + convexity" stroke={RC.colors[2]} dot={false} strokeDasharray="2 2" />
                <ReferenceDot x={+(ytm * 100).toFixed(2)} y={risk.clean} r={4} fill={RC.colors[0]} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
          <Section title="Rate shocks: % price change" info="duration">
            <DataTable rows={shocks} rowKey={(s) => String(s.s)} csvName="bond-shocks" columns={[
              { key: 's', label: 'Yield change', align: 'left', value: (s) => s.s, render: (s) => <span className="num">{s.s > 0 ? '+' : ''}{s.s} bp</span> },
              { key: 'a', label: 'Actual', value: (s) => s.act, render: (s) => <span className={`num ${signClass(s.act)}`}>{fmtPct(s.act, 2, true)}</span> },
              { key: 'd', label: 'Duration only', value: (s) => s.dur, render: (s) => <span className="num text-zinc-400">{fmtPct(s.dur, 2, true)}</span> },
              { key: 'c', label: '+ Convexity', value: (s) => s.conv, render: (s) => <span className="num">{fmtPct(s.conv, 2, true)}</span> },
              { key: 'e', label: 'Error left', value: (s) => s.act - s.conv, render: (s) => <span className="num text-muted">{((s.act - s.conv) * 100).toFixed(3)}pt</span> },
            ]} />
          </Section>
        </div>
      </div>
      <Section title="Remaining cash flows">
        <DataTable rows={flows} rowKey={(f) => String(f.period)} csvName="bond-cashflows" maxHeight={200} columns={[
          { key: 'p', label: '#', align: 'left', value: (f) => f.period },
          { key: 't', label: 'Years from now', value: (f) => f.t, render: (f) => <span className="num">{f.t.toFixed(3)}</span> },
          { key: 'cf', label: 'Cash flow', value: (f) => f.cf, render: (f) => <span className="num">{fmtNum(f.cf, 4)}</span> },
          { key: 'df', label: 'Discount factor', value: (f) => f.df, render: (f) => <span className="num">{f.df.toFixed(6)}</span> },
          { key: 'pv', label: 'Present value', value: (f) => f.pv, render: (f) => <span className="num text-accent">{fmtNum(f.pv, 4)}</span> },
        ]} />
      </Section>
      <Steps steps={steps} title="Bond math step by step" />
      {isNum(ytm) && <LearnNote title="Why prices and yields move opposite">A bond's payments are fixed. If new bonds pay more (yields rise), yours is worth less, so its price falls until its yield matches. <b>Duration</b> <Info id="duration" /> says how sensitive the price is; longer maturities and lower coupons mean higher duration and more risk.</LearnNote>}
    </div>
  );
}
