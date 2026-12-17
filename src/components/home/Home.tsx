/** The friendly start page: your money, what you watch, the market today, and guided next steps. */
import { useState } from 'react';
import { clsx } from 'clsx';
import { useUser, uid, EXAMPLE_HOLDINGS } from '../../store/user';
import { useSettings } from '../../store/settings';
import { useNav } from '../../store/nav';
import { useWorkspace } from '../../store/workspace';
import { useData } from '../../lib/data/useData';
import { getQuotes, toSecurity } from '../../lib/data/market';
import type { Security } from '../../lib/data/types';
import { Btn, Badge, Input, NumInput } from '../ui';
import { StockSearch } from './StockSearch';
import { KeySetup } from './KeySetup';
import { StockReport } from './StockReport';
import { fmtMoney, fmtPct, fmtPrice, signClass } from '../../lib/format';

const MARKET: { sec: Security; label: string }[] = [
  { sec: { symbol: 'SPY', kind: 'equity' }, label: 'US stocks (S&P 500)' },
  { sec: { symbol: 'QQQ', kind: 'equity' }, label: 'Tech stocks (Nasdaq 100)' },
  { sec: { symbol: 'DIA', kind: 'equity' }, label: 'Big US companies (Dow)' },
  { sec: { symbol: 'BTC', kind: 'crypto' }, label: 'Bitcoin' },
  { sec: { symbol: 'ETH', kind: 'crypto' }, label: 'Ethereum' },
];

const TASKS: { fn: string; icon: string; title: string; text: string }[] = [
  { fn: 'DCF', icon: '🧮', title: 'Is a stock worth its price?', text: 'Estimate what a company is worth from its future cash, step by step.' },
  { fn: 'PORT', icon: '🛡️', title: 'How risky is my portfolio?', text: 'See how much you could lose in a bad month, and how your stocks move together.' },
  { fn: 'BT', icon: '🧪', title: 'Test an investing idea', text: 'See how a rule (e.g. “sell when it drops below its 200-day average”) would have done in the past.' },
  { fn: 'EQS', icon: '🔎', title: 'Find new stocks', text: 'Filter ~100 big US companies by price, growth, dividends and more.' },
  { fn: 'OSA', icon: '📈', title: 'Understand options', text: 'Pick a strategy and see what you can win or lose before you risk a dollar.' },
  { fn: 'ECO', icon: '🏛️', title: 'What is the economy doing?', text: 'Inflation, jobs and interest rates — and why each one matters for stocks.' },
  { fn: 'TVM', icon: '🏠', title: 'Loan & savings calculator', text: 'Mortgage payments, how savings grow, how extra payments save interest.' },
  { fn: 'GLOS', icon: '📖', title: 'Look up a finance term', text: 'Plain-English meaning of 235 terms, with examples.' },
];

export function Home() {
  const stock = useNav((s) => s.stock);
  if (stock) return <div className="h-full overflow-auto"><StockReport sec={stock} key={stock.symbol} /></div>;
  return <HomePage />;
}

function HomePage() {
  const hasKey = useSettings((s) => !!s.keys.finnhub || !!s.keys.twelvedata || !!s.keys.fmp);
  const hour = new Date().getHours();
  return (
    <div className="h-full overflow-auto">
      <div className="max-w-5xl mx-auto p-4 space-y-5">
        <div>
          <h1 className="text-[24px] text-white font-semibold">{hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'} 👋</h1>
          <p className="text-[13px] text-zinc-400">Everything you need to follow your investments, explained in plain English.</p>
        </div>
        <StockSearch />
        {!hasKey && <KeySetup />}
        <MyStocks />
        <div className="grid md:grid-cols-2 gap-4"><Watching /><MarketToday /></div>
        <section className="space-y-2">
          <h2 className="text-[15px] text-white font-semibold">What would you like to do?</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {TASKS.map((t) => (
              <button key={t.fn} onClick={() => useWorkspace.getState().openFunction(t.fn, undefined)} className="text-left rounded-xl border border-line bg-panel/60 hover:border-accent/60 hover:bg-panel2 p-3 space-y-1 transition-colors">
                <div className="text-[22px]">{t.icon}</div>
                <div className="text-[13px] text-white font-semibold">{t.title}</div>
                <div className="text-[11px] text-zinc-400 leading-snug">{t.text}</div>
              </button>
            ))}
          </div>
        </section>
        {hasKey && <KeySetup />}
        <p className="text-[11px] text-muted text-center pb-4">Prefer the full multi-window workspace? Tap <b>Pro view</b> at the top. Tip: every <span className="inline-flex w-3.5 h-3.5 rounded-full border border-sky-500 text-[9px] items-center justify-center">?</span> explains a term.</p>
      </div>
    </div>
  );
}

function Card({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return <section className="rounded-xl border border-line bg-panel/50 p-3 space-y-2"><div className="flex items-center"><h2 className="text-[15px] text-white font-semibold">{title}</h2><div className="ml-auto">{right}</div></div>{children}</section>;
}

function MyStocks() {
  const holdings = useUser((s) => s.holdings);
  const { upsertHolding, removeHolding } = useUser.getState();
  const open = useNav((s) => s.open);
  const [adding, setAdding] = useState(false);
  const [sym, setSym] = useState(''); const [qty, setQty] = useState(10); const [cost, setCost] = useState(0);
  const secs = holdings.map((h) => ({ symbol: h.symbol, kind: h.kind }) as Security);
  const quotes = useData(holdings.length ? `home-pq:${secs.map((s) => s.symbol).join(',')}` : null, () => getQuotes(secs), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const rows = holdings.map((h) => {
    const q = quotes.data?.[h.symbol]; const live = q && 'data' in q ? q.data : undefined;
    const price = h.manualPrice ?? live?.price ?? h.cost;
    return { h, price, value: price * h.quantity, basis: h.cost * h.quantity, day: live ? live.change * h.quantity : 0, demo: !!(q && 'meta' in q && q.meta.demo), known: !!live };
  });
  const total = rows.reduce((s, r) => s + r.value, 0), basis = rows.reduce((s, r) => s + r.basis, 0), day = rows.reduce((s, r) => s + r.day, 0);
  const demo = rows.some((r) => r.demo);
  const add = () => {
    const s = sym.trim().toUpperCase(); if (!s || qty <= 0) return;
    const sec = toSecurity(s);
    upsertHolding({ id: uid(), symbol: s, kind: sec.kind, assetClass: sec.kind === 'crypto' ? 'crypto' : 'equity', quantity: qty, cost });
    setSym(''); setQty(10); setCost(0); setAdding(false);
  };
  return (
    <Card title="My stocks" right={<div className="flex gap-2"><Btn size="xs" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ Add a stock I own'}</Btn>{holdings.length > 0 && <Btn size="xs" onClick={() => useWorkspace.getState().openFunction('PORT', undefined)}>Risk &amp; details →</Btn>}</div>}>
      {adding && (
        <div className="flex flex-wrap gap-2 items-end border border-line rounded-lg p-2 bg-ink/50">
          <label className="text-[11px] text-zinc-400">Ticker<Input value={sym} onChange={(e) => setSym(e.target.value)} placeholder="e.g. AAPL" className="block w-28" /></label>
          <label className="text-[11px] text-zinc-400">How many shares<NumInput value={qty} onChange={setQty} /></label>
          <label className="text-[11px] text-zinc-400">What you paid per share<NumInput value={cost} onChange={setCost} step={1} /></label>
          <Btn variant="primary" onClick={add} disabled={!sym.trim()}>Save</Btn>
          <span className="text-[10px] text-muted w-full">Saved only in this browser. Not sure of your average price? Enter the rough number — you can edit it later.</span>
        </div>
      )}
      {holdings.length === 0 && !adding && (
        <div className="space-y-2">
          <p className="text-[13px] text-zinc-400">Add the stocks you own and I'll show what they're worth today, how much you've made, and how risky the mix is. Nothing leaves your browser.</p>
          <Btn size="xs" variant="ghost" onClick={() => useUser.getState().setHoldings(EXAMPLE_HOLDINGS.map((h) => ({ ...h, id: uid() })))}>Just exploring? Load an example portfolio</Btn>
        </div>
      )}
      {holdings.length > 0 && (
        <>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-1">
            <div><div className="text-[11px] text-muted">Worth today</div><div className="num text-[26px] text-white leading-none">{fmtMoney(total)}</div></div>
            <div><div className="text-[11px] text-muted">Today</div><div className={clsx('num text-[16px]', signClass(day))}>{day >= 0 ? '+' : ''}{fmtMoney(day)}</div></div>
            <div><div className="text-[11px] text-muted">Since you bought</div><div className={clsx('num text-[16px]', signClass(total - basis))}>{total - basis >= 0 ? '+' : ''}{fmtMoney(total - basis)} ({fmtPct(basis ? total / basis - 1 : 0, 1, true)})</div></div>
            {demo && <Badge tone="demo">DEMO prices</Badge>}
          </div>
          <table className="w-full text-[12px]">
            <thead><tr className="text-[10px] uppercase text-muted text-right"><th className="text-left font-normal">Stock</th><th className="font-normal">Shares</th><th className="font-normal">Price</th><th className="font-normal">Value</th><th className="font-normal">Gain/loss</th><th /></tr></thead>
            <tbody>{rows.map((r) => { const g = r.basis ? r.value / r.basis - 1 : 0; return (
              <tr key={r.h.id} className="border-t border-line/50 num text-right">
                <td className="text-left py-1"><button className="text-accent hover:underline" onClick={() => open({ symbol: r.h.symbol, kind: r.h.kind })}>{r.h.symbol}</button></td>
                <td>{r.h.quantity}</td><td>{r.known || r.h.manualPrice ? fmtPrice(r.price) : <span className="text-muted" title="No live price — using what you paid">—</span>}</td><td>{fmtMoney(r.value)}</td>
                <td className={signClass(g)}>{r.known || r.h.manualPrice ? fmtPct(g, 1, true) : '—'}</td>
                <td><button className="text-muted hover:text-red-400" title="Remove" onClick={() => removeHolding(r.h.id)}>×</button></td>
              </tr>); })}</tbody>
          </table>
          {rows.some((r) => !r.known && !r.h.manualPrice) && !quotes.loading && <p className="text-[11px] text-amber-300">Some stocks have no live price yet — add your free key above to fill them in.</p>}
        </>
      )}
    </Card>
  );
}

function Watching() {
  const { watchlists, activeWatchlist, removeFromWatchlist } = useUser();
  const open = useNav((s) => s.open);
  const list = watchlists.find((w) => w.id === activeWatchlist) ?? watchlists[0];
  const items = list?.items ?? [];
  const q = useData(items.length ? `home-wq:${items.map((i) => i.symbol).join(',')}` : null, () => getQuotes(items), { refreshMs: 60_000, maxAgeMs: 30_000 });
  return (
    <Card title="Stocks I'm watching" right={<Btn size="xs" variant="ghost" onClick={() => useWorkspace.getState().openFunction('W', undefined)}>Edit list</Btn>}>
      {items.length === 0 && <p className="text-[12px] text-zinc-400">Search for a company above and tap “☆ Watch this”.</p>}
      <ul>{items.map((s) => { const r = q.data?.[s.symbol]; const d = r && 'data' in r ? r.data : undefined; return (
        <li key={s.symbol} className="flex items-center gap-2 py-1 border-t border-line/40 first:border-0 num text-[12px]">
          <button className="text-accent hover:underline w-16 text-left" onClick={() => open(s)}>{s.symbol}</button>
          <span className="text-zinc-500 truncate flex-1 font-sans text-[11px]">{s.name}</span>
          <span className="text-white">{d ? fmtPrice(d.price) : '—'}</span>
          <span className={clsx('w-16 text-right', signClass(d?.changePct))}>{d ? fmtPct(d.changePct, 2, true) : ''}</span>
          <button className="text-muted hover:text-red-400" title="Stop watching" onClick={() => removeFromWatchlist(list.id, s.symbol)}>×</button>
        </li>); })}</ul>
    </Card>
  );
}

function MarketToday() {
  const open = useNav((s) => s.open);
  const q = useData('home-market', () => getQuotes(MARKET.map((m) => m.sec)), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const demo = MARKET.some((m) => { const r = q.data?.[m.sec.symbol]; return r && 'meta' in r && r.meta.demo; });
  return (
    <Card title="The market today" right={demo ? <Badge tone="demo">DEMO</Badge> : undefined}>
      <ul>{MARKET.map((m) => { const r = q.data?.[m.sec.symbol]; const d = r && 'data' in r ? r.data : undefined; return (
        <li key={m.sec.symbol} className="flex items-center gap-2 py-1 border-t border-line/40 first:border-0 text-[12px]">
          <button className="text-zinc-200 hover:text-accent text-left flex-1" onClick={() => open(m.sec)}>{m.label}</button>
          <span className="num text-white">{d ? fmtPrice(d.price) : '—'}</span>
          <span className={clsx('num w-16 text-right', signClass(d?.changePct))}>{d ? fmtPct(d.changePct, 2, true) : ''}</span>
        </li>); })}</ul>
      <p className="text-[10px] text-muted">Stock indexes are shown through the funds that track them (SPY, QQQ, DIA).</p>
    </Card>
  );
}
