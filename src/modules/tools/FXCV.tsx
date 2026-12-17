/** FXCV — currency converter at the latest ECB reference rates. */
import { useData } from '../../lib/data/useData';
import { fx } from '../../lib/data/market';
import { crossRate } from '../../lib/quant/fx';
import { useParam } from '../../components/PanelContext';
import { Field, NumInput, Select, Btn } from '../../components/ui';
import { DataState, Skeleton, SourceBadge } from '../../components/data';
import { Summary, LearnNote } from '../../components/learn';

const MAJORS = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'CNY', 'INR', 'BRL', 'MXN', 'SEK'];

export default function FXCV() {
  const rates = useData('fx:latest:USD', () => fx.latest('USD'), { maxAgeMs: 3_600_000 });
  const names = useData('fx:currencies', () => fx.currencies(), { maxAgeMs: 86_400_000 });
  const [amt, setAmt] = useParam<number>('amt', 1000);
  const [from, setFrom] = useParam<string>('from', 'USD');
  const [to, setTo] = useParam<string>('to', 'EUR');
  if (rates.error && !rates.data) return <div className="p-2"><DataState error={rates.error} onRetry={rates.reload} what="exchange rates" /></div>;
  if (!rates.data) return <div className="p-2"><Skeleton rows={6} /></div>;
  const r: Record<string, number> = { ...rates.data.rates, USD: 1 };
  const codes = Object.keys(r).sort();
  const rate = crossRate(r, from, to);
  const label = (c: string) => `${c}${names.data?.[c] ? ` — ${names.data[c]}` : ''}`;
  return (
    <div className="p-2 space-y-2">
      <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-end">
        <Field label="Amount"><NumInput value={amt} step={100} digits={2} onChange={setAmt} /></Field>
        <span />
        <span />
        <Field label="From"><Select value={from} onChange={setFrom} options={codes.map((c) => ({ value: c, label: label(c) }))} className="w-full" /></Field>
        <Btn size="xs" onClick={() => { setFrom(to); setTo(from); }} title="Swap">⇄</Btn>
        <Field label="To"><Select value={to} onChange={setTo} options={codes.map((c) => ({ value: c, label: label(c) }))} className="w-full" /></Field>
      </div>
      <div className="border border-line rounded p-3 text-center">
        <div className="text-muted text-[11px] num">{amt.toLocaleString()} {from} =</div>
        <div className="text-accent text-[22px] num">{(amt * rate).toLocaleString(undefined, { maximumFractionDigits: 2 })} {to}</div>
        <div className="text-[11px] text-muted num">1 {from} = {rate.toPrecision(6)} {to} · 1 {to} = {(1 / rate).toPrecision(6)} {from}</div>
      </div>
      <Summary lines={[`At the ECB reference rate of ${rates.data.date}, ${amt.toLocaleString()} ${from} buys ${(amt * rate).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${to}. Banks and card issuers usually charge 1–3% on top of this "mid-market" rate.`]} />
      <table className="w-full text-[11px] num">
        <tbody>{MAJORS.filter((c) => c !== from && r[c]).map((c) => <tr key={c} className="border-t border-line/40"><td className="text-muted py-0.5">{label(c)}</td><td className="text-right">{(amt * crossRate(r, from, c)).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td></tr>)}</tbody>
      </table>
      <SourceBadge meta={{ source: 'ECB via Frankfurter', asOf: Date.parse(rates.data.date), delay: 'Daily reference rate' }} />
      <LearnNote title="Mid-market rate">The rate shown is the midpoint between buying and selling prices. It's the fair benchmark to judge what your bank charges you.</LearnNote>
    </div>
  );
}
