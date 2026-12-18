/** Step-by-step, plain-language setup for the free data keys. */
import { useState } from 'react';
import { useSettings, type ProviderId } from '../../store/settings';
import { finnhub, td } from '../../lib/data/market';
import { Btn, Input, Badge } from '../ui';

interface Step { id: ProviderId; name: string; url: string; why: string; how: string[]; test: () => Promise<unknown> }

const STEPS: Step[] = [
  { id: 'finnhub', name: 'Finnhub', url: 'https://finnhub.io/register', why: 'Real stock prices, company facts, ratios, news and analyst opinions.',
    how: ['Click “Get my free key” and sign up with your email.', 'After you log in, your key is shown on the first page (a long string of letters and numbers).', 'Copy it and paste it below.'], test: () => finnhub.quote('AAPL') },
  { id: 'twelvedata', name: 'Twelve Data', url: 'https://twelvedata.com/register', why: 'The price history behind stock charts and the “test an idea” tool.',
    how: ['Click “Get my free key” and sign up.', 'Open your dashboard and find “API key”, then copy it.', 'Paste it below.'], test: () => td.quote('AAPL') },
];

function KeyStep({ s, n }: { s: Step; n: number }) {
  const key = useSettings((x) => x.keys[s.id] ?? '');
  const setKey = useSettings((x) => x.setKey);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; msg: string } | null>(null);
  const test = async () => {
    setBusy(true); setRes(null);
    try { await s.test(); setRes({ ok: true, msg: 'It works! Real data is now switched on.' }); }
    catch (e) { setRes({ ok: false, msg: `That didn't work: ${e instanceof Error ? e.message : String(e)}. Check you copied the whole key with no spaces.` }); }
    setBusy(false);
  };
  return (
    <div className="border border-line rounded-lg p-3 space-y-2 bg-panel/60">
      <div className="flex items-center gap-2">
        <span className="w-6 h-6 rounded-full bg-accent/20 text-accent text-[12px] flex items-center justify-center font-bold">{n}</span>
        <span className="text-[14px] text-white font-semibold">{s.name}</span>
        {key && <Badge tone="ok">key saved</Badge>}
        <a href={s.url} target="_blank" rel="noreferrer noopener" className="ml-auto"><Btn variant="primary" size="xs">Get my free key ↗</Btn></a>
      </div>
      <p className="text-[12px] text-zinc-300">{s.why}</p>
      <ol className="list-decimal list-inside text-[12px] text-zinc-400 space-y-0.5">{s.how.map((h) => <li key={h}>{h}</li>)}</ol>
      <div className="flex gap-2">
        <Input type="password" value={key} onChange={(e) => setKey(s.id, e.target.value)} placeholder="Paste your key here" autoComplete="off" spellCheck={false} className="flex-1 min-w-0" />
        <Btn onClick={test} disabled={!key || busy}>{busy ? 'Checking…' : 'Check it works'}</Btn>
      </div>
      {res && <div className={`text-[12px] ${res.ok ? 'text-up' : 'text-slate-300'}`}>{res.ok ? '✓ ' : '✗ '}{res.msg}</div>}
    </div>
  );
}

export function KeySetup() {
  const keys = useSettings((s) => s.keys);
  const have = STEPS.filter((s) => keys[s.id]).length;
  const [open, setOpen] = useState(true);
  return (
    <section className="rounded-xl border border-sky-700/40 bg-sky-950/10 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] text-white font-semibold">{have === 0 ? 'Optional: switch on live prices (free, about 3 minutes)' : have < STEPS.length ? 'Nice — one more optional step' : 'Real data is switched on ✓'}</h2>
          <p className="text-[12px] text-zinc-300 mt-0.5">Without a key you already see <b className="text-white">real prices from the last market close</b> for about 130 big US stocks &amp; ETFs (saved daily, also offline). A free “key” — just a password from a data company — adds <b className="text-white">live prices during the day</b>, any company worldwide, analyst opinions and company news. It is stored only in <i>your</i> browser and never sent to anyone else.</p>
        </div>
        <Btn size="xs" variant="ghost" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show steps'}</Btn>
      </div>
      {open && <div className="grid md:grid-cols-2 gap-3">{STEPS.map((s, i) => <KeyStep key={s.id} s={s} n={i + 1} />)}</div>}
      {open && <p className="text-[11px] text-muted">More free keys (financial statements, economic data, options) are in <b>Pro view → Keys</b>, but these two cover almost everything.</p>}
    </section>
  );
}
