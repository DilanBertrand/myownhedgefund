/**
 * TVM — time value of money: loan payments and amortisation, savings growth,
 * NPV/IRR of cash flows, and APR ↔ effective annual rate.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { pmt, fv, amortization, npv, irr, effectiveAnnualRate } from '../../lib/quant/tvm';
import { Summary, LearnNote, Steps } from '../../components/learn';
import { Tabs, Field, NumInput, Stat, Section, Input } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { fmtMoney, fmtPct, fmtPrice, isNum } from '../../lib/format';

type Tab = 'loan' | 'save' | 'npv' | 'rate';

export default function TVM() {
  const [tab, setTab] = useParam<Tab>('tab', 'loan');
  return (
    <div className="p-2 space-y-2">
      <Tabs value={tab} onChange={setTab} options={[{ value: 'loan', label: 'Loan / mortgage' }, { value: 'save', label: 'Savings growth' }, { value: 'npv', label: 'NPV & IRR' }, { value: 'rate', label: 'APR ↔ EAR' }]} />
      {tab === 'loan' && <Loan />}
      {tab === 'save' && <Save />}
      {tab === 'npv' && <Npv />}
      {tab === 'rate' && <Rate />}
    </div>
  );
}

function Loan() {
  const [P, setP] = useParam<number>('P', 400000);
  const [apr, setApr] = useParam<number>('apr', 0.065);
  const [yrs, setYrs] = useParam<number>('yrs', 30);
  const [extra, setExtra] = useParam<number>('extra', 0);
  const n = Math.round(yrs * 12), i = apr / 12;
  // Monthly payment that pays the loan off exactly: P·i / (1 − (1+i)^−n)
  const pay = pmt(i, n, P);
  const rows = useMemo(() => amortization(P, i, n, extra), [P, i, n, extra]);
  const base = useMemo(() => amortization(P, i, n, 0), [P, i, n]);
  const interest = rows.reduce((s, r) => s + r.interest, 0), baseInt = base.reduce((s, r) => s + r.interest, 0);
  const yearly = rows.filter((r) => r.period % 12 === 0 || r.period === rows.length).map((r) => ({ y: Math.ceil(r.period / 12), Balance: r.balance, 'Interest paid': rows.slice(0, r.period).reduce((s, x) => s + x.interest, 0), 'Principal paid': P - r.balance }));
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Field label="Loan amount"><NumInput value={P} step={1000} onChange={setP} /></Field>
        <Field label="Interest rate (APR)" info="apr-ear"><NumInput pct value={apr} onChange={setApr} /></Field>
        <Field label="Term (years)"><NumInput value={yrs} onChange={(v) => setYrs(Math.max(1, v))} /></Field>
        <Field label="Extra monthly payment"><NumInput value={extra} step={50} onChange={(v) => setExtra(Math.max(0, v))} /></Field>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-line rounded p-2">
        <Stat label="Monthly payment" info="loan-payment" value={fmtPrice(pay + extra)} valueClass="text-accent text-[16px]" sub={extra ? `${fmtPrice(pay)} + ${fmtPrice(extra)} extra` : undefined} />
        <Stat label="Total interest" value={fmtMoney(interest)} />
        <Stat label="Total paid" value={fmtMoney(P + interest)} />
        <Stat label="Paid off in" value={`${(rows.length / 12).toFixed(1)} years`} sub={extra ? `saves ${fmtMoney(baseInt - interest)} interest` : undefined} />
      </div>
      <Summary lines={[
        `Borrowing ${fmtMoney(P)} at ${fmtPct(apr, 2)} for ${yrs} years costs ${fmtPrice(pay)} a month; over the life of the loan you pay ${fmtMoney(interest)} in interest — ${fmtPct(interest / P, 0)} of the amount borrowed.`,
        `In the first payment, ${fmtPrice(rows[0]?.interest)} is interest and only ${fmtPrice(rows[0]?.principal)} reduces the debt; that balance shifts over time.`,
        extra ? `Paying ${fmtPrice(extra)} extra each month clears the loan ${((n - rows.length) / 12).toFixed(1)} years early and saves ${fmtMoney(baseInt - interest)}.` : 'Try an extra monthly payment to see how much interest it saves.',
      ]} />
      <ChartBox title="Balance and cumulative interest by year" info="amortization" height={200} name="amortization">
        <ResponsiveContainer>
          <AreaChart data={yearly}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis dataKey="y" {...RC.axis} />
            <YAxis {...RC.axis} width={56} tickFormatter={(v) => fmtMoney(v, 0)} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => fmtMoney(v)} labelFormatter={(v) => `Year ${v}`} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Area dataKey="Balance" stroke={RC.colors[1]} fill="rgba(34,211,238,0.15)" />
            <Area dataKey="Interest paid" stroke={RC.colors[6]} fill="rgba(244,63,94,0.15)" />
            <Area dataKey="Principal paid" stroke={RC.colors[3]} fill="rgba(163,230,53,0.12)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartBox>
      <Steps steps={[
        { label: 'Monthly rate', formula: 'i = APR / 12', substituted: `${fmtPct(apr, 3)} / 12`, value: fmtPct(i, 4) },
        { label: 'Number of payments', formula: 'n = years × 12', value: n },
        { label: 'Payment', formula: 'PMT = P·i / (1 − (1+i)^−n)', substituted: `${P} × ${i.toFixed(6)} / (1 − (1+${i.toFixed(6)})^−${n})`, value: fmtPrice(pay), explain: 'The level payment that covers interest and repays all principal by the last month.' },
      ]} />
      <DataTable csvName="amortization" rows={rows} rowKey={(r) => String(r.period)} maxHeight={220} columns={[
        { key: 'p', label: 'Month', align: 'left', value: (r) => r.period },
        { key: 'pay', label: 'Payment', value: (r) => r.payment, render: (r) => <span className="num">{fmtPrice(r.payment)}</span> },
        { key: 'i', label: 'Interest', value: (r) => r.interest, render: (r) => <span className="num text-down">{fmtPrice(r.interest)}</span> },
        { key: 'pr', label: 'Principal', value: (r) => r.principal, render: (r) => <span className="num text-up">{fmtPrice(r.principal)}</span> },
        { key: 'b', label: 'Balance', value: (r) => r.balance, render: (r) => <span className="num">{fmtPrice(r.balance)}</span> },
      ]} />
    </>
  );
}

function Save() {
  const [start, setStart] = useParam<number>('start', 10000);
  const [monthly, setMonthly] = useParam<number>('monthly', 500);
  const [rate, setRate] = useParam<number>('rate', 0.07);
  const [yrs, setYrs] = useParam<number>('syrs', 30);
  const [infl, setInfl] = useParam<number>('infl', 0.025);
  const i = rate / 12;
  const data = Array.from({ length: Math.round(yrs) + 1 }, (_, y) => {
    const v = fv(i, y * 12, monthly, start);
    const contrib = start + monthly * 12 * y;
    return { y, Value: v, Contributions: contrib, 'In today\'s money': v / (1 + infl) ** y };
  });
  const end = data[data.length - 1];
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <Field label="Starting amount" info="pv"><NumInput value={start} step={1000} onChange={setStart} /></Field>
        <Field label="Monthly contribution"><NumInput value={monthly} step={50} onChange={setMonthly} /></Field>
        <Field label="Annual return" info="compounding"><NumInput pct value={rate} onChange={setRate} /></Field>
        <Field label="Years"><NumInput value={yrs} onChange={(v) => setYrs(Math.max(1, Math.min(80, v)))} /></Field>
        <Field label="Inflation" info="real-nominal"><NumInput pct value={infl} onChange={setInfl} /></Field>
      </div>
      <div className="grid grid-cols-3 gap-2 border border-line rounded p-2">
        <Stat label="Future value" info="fv" value={fmtMoney(end.Value)} valueClass="text-accent text-[16px]" />
        <Stat label="You put in" value={fmtMoney(end.Contributions)} />
        <Stat label="Growth from returns" value={fmtMoney(end.Value - end.Contributions)} sub={`worth ${fmtMoney(end["In today's money"])} in today's money`} />
      </div>
      <Summary lines={[`Investing ${fmtMoney(start)} now plus ${fmtMoney(monthly)} a month at ${fmtPct(rate, 1)} grows to ${fmtMoney(end.Value)} in ${yrs} years. ${fmtPct((end.Value - end.Contributions) / end.Value, 0)} of that is compounding — returns earning returns.`, `After ${fmtPct(infl, 1)} yearly inflation, that buys what ${fmtMoney(end["In today's money"])} buys today.`]} />
      <ChartBox title="Growth over time" info="compounding" height={210} name="savings">
        <ResponsiveContainer>
          <AreaChart data={data}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis dataKey="y" {...RC.axis} />
            <YAxis {...RC.axis} width={56} tickFormatter={(v) => fmtMoney(v, 0)} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => fmtMoney(v)} labelFormatter={(v) => `Year ${v}`} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Area dataKey="Value" stroke={RC.colors[0]} fill="rgba(77,163,255,0.15)" />
            <Area dataKey="Contributions" stroke={RC.colors[1]} fill="rgba(34,211,238,0.12)" />
            <Area dataKey="In today's money" stroke={RC.colors[2]} fill="none" strokeDasharray="4 3" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartBox>
    </>
  );
}

function Npv() {
  const [flows, setFlows] = useParam<string>('flows', '-10000, 3000, 3500, 4000, 4500');
  const [rate, setRate] = useParam<number>('drate', 0.08);
  const cf = flows.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x));
  const v = npv(rate, cf), r = cf.length > 1 ? irr(cf) : NaN;
  return (
    <>
      <div className="grid grid-cols-[1fr_140px] gap-2">
        <Field label="Cash flows, year 0 first (negative = money out)" hint="e.g. -10000, 3000, 3500…"><Input value={flows} onChange={(e) => setFlows(e.target.value)} className="w-full num" /></Field>
        <Field label="Discount rate" info="discount-rate"><NumInput pct value={rate} onChange={setRate} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-2 border border-line rounded p-2">
        <Stat label="Net present value" info="npv" value={fmtMoney(v)} valueClass={v >= 0 ? 'text-up text-[16px]' : 'text-down text-[16px]'} />
        <Stat label="Internal rate of return" info="irr" value={isNum(r) ? fmtPct(r, 2) : 'n/a'} />
      </div>
      <Summary lines={[`At a ${fmtPct(rate, 1)} required return the project is worth ${fmtMoney(v)} today: ${v >= 0 ? 'it earns more than your hurdle rate — accept' : 'it earns less than your hurdle rate — reject'}.`, isNum(r) ? `Its IRR (${fmtPct(r, 2)}) is the rate at which NPV would be exactly zero.` : '']} />
      <DataTable rows={cf.map((c, t) => ({ t, c, df: 1 / (1 + rate) ** t }))} rowKey={(x) => String(x.t)} csvName="npv" columns={[
        { key: 't', label: 'Year', align: 'left', value: (x) => x.t },
        { key: 'c', label: 'Cash flow', value: (x) => x.c, render: (x) => <span className="num">{fmtMoney(x.c)}</span> },
        { key: 'df', label: 'Discount factor 1/(1+r)ᵗ', value: (x) => x.df, render: (x) => <span className="num">{x.df.toFixed(4)}</span> },
        { key: 'pv', label: 'Present value', value: (x) => x.c * x.df, render: (x) => <span className="num text-accent">{fmtMoney(x.c * x.df)}</span> },
      ]} />
    </>
  );
}

function Rate() {
  const [apr, setApr] = useParam<number>('rapr', 0.2);
  return (
    <>
      <Field label="Nominal annual rate (APR)" info="apr-ear"><NumInput pct value={apr} onChange={setApr} /></Field>
      <Section title="Effective annual rate by compounding frequency">
        <table className="w-full text-[11px] num">
          <tbody>{[['Annually', 1], ['Semi-annually', 2], ['Quarterly', 4], ['Monthly', 12], ['Daily', 365]].map(([n, m]) => (
            <tr key={n} className="border-t border-line/40"><td className="py-0.5 text-zinc-300 font-sans">{n}</td><td className="text-right text-accent">{fmtPct(effectiveAnnualRate(apr, m as number), 3)}</td></tr>
          ))}<tr className="border-t border-line/40"><td className="py-0.5 text-zinc-300 font-sans">Continuous</td><td className="text-right text-accent">{fmtPct(Math.exp(apr) - 1, 3)}</td></tr></tbody>
        </table>
      </Section>
      <Summary lines={[`A ${fmtPct(apr, 1)} APR compounded monthly really costs ${fmtPct(effectiveAnnualRate(apr, 12), 2)} a year — interest is charged on previous interest. Compare loans and savings using the EAR.`]} />
      <LearnNote title="APR vs EAR">APR is the headline rate; EAR = (1 + APR/m)^m − 1 is what you actually pay or earn once compounding m times a year is included.</LearnNote>
    </>
  );
}
