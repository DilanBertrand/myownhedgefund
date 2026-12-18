/** Home dashboard: your money, the market pulse, what you watch, news and guided tools. */
import { useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { useUser, uid, EXAMPLE_HOLDINGS } from '../../store/user';
import { useSettings } from '../../store/settings';
import { useNav } from '../../store/nav';
import { useWorkspace } from '../../store/workspace';
import { useData } from '../../lib/data/useData';
import { getQuotes, getCandles, getNews, toSecurity } from '../../lib/data/market';
import { loadAligned } from '../../modules/portfolio/history';
import type { Range, Security } from '../../lib/data/types';
import { Btn, Input, NumInput } from '../ui';
import { StockSearch } from './StockSearch';
import { KeySetup } from './KeySetup';
import { OfflineCard } from '../OfflineCard';
import { FreshnessBadge, allLive } from '../data';
import { useOffline } from '../../lib/offline/offline';
import { StockReport } from './StockReport';
import { AreaChart, MiniArea, Glass, SectionTitle, useCountUp } from './visuals';
import { MoodGauge } from './fx';
import { fmtMoney, fmtPct, fmtPrice, heatColor, signClass, timeAgo } from '../../lib/format';

const PULSE: { sec: Security; label: string }[] = [
  { sec: { symbol: 'SPY', kind: 'equity' }, label: 'S&P 500' },
  { sec: { symbol: 'QQQ', kind: 'equity' }, label: 'Nasdaq 100' },
  { sec: { symbol: 'DIA', kind: 'equity' }, label: 'Dow Jones' },
  { sec: { symbol: 'IWM', kind: 'equity' }, label: 'Small caps' },
  { sec: { symbol: 'TLT', kind: 'equity' }, label: 'Long bonds' },
  { sec: { symbol: 'BTC', kind: 'crypto' }, label: 'Bitcoin' },
  { sec: { symbol: 'ETH', kind: 'crypto' }, label: 'Ethereum' },
  { sec: { symbol: 'SOL', kind: 'crypto' }, label: 'Solana' },
];

const TOOLS: { fn: string; title: string; text: string; c: string }[] = [
  { fn: 'DCF', title: 'Is it worth the price?', text: 'Value a company from its future cash — every step shown.', c: '77,163,255' },
  { fn: 'PORT', title: 'Portfolio risk', text: 'Worst-case losses, correlations and an efficient mix.', c: '34,211,238' },
  { fn: 'BT', title: 'Test an idea', text: 'See how a trading rule would have done in the past.', c: '232,121,249' },
  { fn: 'EQS', title: 'Find stocks', text: 'Screen 100 big US names by growth, value and dividends.', c: '163,230,53' },
  { fn: 'OSA', title: 'Options strategies', text: 'Preview profit and loss before risking a dollar.', c: '249,115,22' },
  { fn: 'ECO', title: 'The economy', text: 'Inflation, jobs and rates — and why they matter.', c: '96,165,250' },
  { fn: 'TVM', title: 'Loans & savings', text: 'Mortgages, compounding and extra payments.', c: '52,211,153' },
  { fn: 'GLOS', title: 'Finance dictionary', text: '235 terms in plain English with examples.', c: '244,63,94' },
];

const PIE = ['#5b8def', '#7c9cc4', '#3f6fb5', '#8aa0b8', '#4c82a8', '#a3b4c6', '#2f5d8c', '#6c8299', '#98aec3', '#506a85'];

export function Home() {
  const stock = useNav((s) => s.stock);
  if (stock) return <div className="h-full overflow-auto home-bg"><StockReport sec={stock} key={stock.symbol} /></div>;
  return <HomePage />;
}

function HomePage() {
  const hasKey = useSettings((s) => !!s.keys.finnhub || !!s.keys.twelvedata || !!s.keys.fmp);
  const open = useNav((s) => s.open);
  const offlineReady = useOffline((s) => s.appReady && !!s.status.snapSavedAt);
  const hour = new Date().getHours();
  const track = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest('.spot') as HTMLElement | null; if (!el) return;
    const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <div className="h-full overflow-auto home-bg relative" onMouseMove={track}>
      <div className="max-w-[1280px] mx-auto p-4 md:p-6 space-y-5 relative z-10">
        <div className="hero p-5 md:p-7">
          <div className="text-[10px] uppercase tracking-[0.2em] text-sky-300/80 mb-2">Your market overview</div>
          <div className="flex items-end gap-3 flex-wrap">
            <h1 className="text-[28px] md:text-[36px] font-semibold leading-none tracking-tight"><span className="grad-text">{hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}</span></h1>
            <span className="text-[12px] text-zinc-500 pb-1">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          </div>
          <div className="mt-4"><StockSearch /></div>
          <div className="mt-2 flex flex-wrap gap-1.5 items-center text-[11px] text-zinc-500">
            Quick look:
            {['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'GOOGL', 'BRK.B'].map((s) => <button key={s} onClick={() => open({ symbol: s, kind: 'equity' })} className="num px-2 py-0.5 rounded border border-line hover:border-zinc-500 hover:text-white">{s}</button>)}
          </div>
        </div>

        {!hasKey && <KeySetup />}
        {!offlineReady && <section className="glass p-4 md:p-5"><OfflineCard /></section>}
        <MoneyRow />
        <MarketPulse />
        <div className="grid lg:grid-cols-5 gap-4"><div className="lg:col-span-3"><WatchHeat /></div><div className="lg:col-span-2"><NewsFeed /></div></div>

        <section>
          <SectionTitle>Tools — pick a job</SectionTitle>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {TOOLS.map((t, i) => (
              <button key={t.fn} onClick={() => useWorkspace.getState().openFunction(t.fn, undefined)} style={{ animationDelay: `${i * 40}ms`, ['--chip' as string]: `rgba(${t.c},.55)` }}
                className="glass spot glass-hover rise text-left p-3.5 space-y-1.5">
                <div className="num text-[10px] tracking-widest text-sky-200 bg-blue-500/15 border border-blue-500/30 rounded px-1.5 py-0.5 w-fit">{t.fn}</div>
                <div className="text-[13px] text-white font-semibold">{t.title}</div>
                <div className="text-[11px] text-zinc-400 leading-snug">{t.text}</div>
              </button>
            ))}
          </div>
        </section>
        {offlineReady && <section className="glass p-4 md:p-5"><OfflineCard /></section>}
        {hasKey && <KeySetup />}
        <p className="text-[11px] text-zinc-600 text-center pb-4">Want every window at once? Switch to <b className="text-zinc-400">Pro view</b> at the top. Every <span className="inline-flex w-3.5 h-3.5 rounded-full border border-sky-500 text-[9px] items-center justify-center">?</span> explains a term.</p>
      </div>
    </div>
  );
}

/* ----------------------------- Money row ----------------------------- */
type R = '1M' | '3M' | '6M' | '1Y' | '5Y';

function MoneyRow() {
  const holdings = useUser((s) => s.holdings);
  const [range, setRange] = useState<R>('6M');
  const secs = useMemo(() => holdings.map((h) => ({ symbol: h.symbol, kind: h.kind }) as Security), [holdings]);
  const quotes = useData(holdings.length ? `home-pq:${secs.map((s) => s.symbol).join(',')}` : null, () => getQuotes(secs), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const hist = useData(holdings.length ? `home-pv:${secs.map((s) => s.symbol).join(',')}:${range}` : `home-spy:${range}`, async () => {
    if (holdings.length) return loadAligned(secs, { symbol: 'SPY', kind: 'equity' }, range as Range);
    const c = await getCandles({ symbol: 'SPY', kind: 'equity' }, range as Range, '1day');
    return { dates: c.data.map((k) => new Date(k.time * 1000).toISOString().slice(0, 10)), closes: { SPY: c.data.map((k) => k.close) }, metas: { SPY: c.meta }, failed: {} };
  }, { maxAgeMs: 600_000 });

  const rows = holdings.map((h) => {
    const q = quotes.data?.[h.symbol]; const live = q && 'data' in q ? q.data : undefined;
    const price = h.manualPrice ?? live?.price ?? h.cost;
    return { h, price, value: price * h.quantity, basis: h.cost * h.quantity, day: live ? live.change * h.quantity : 0, demo: !!(q && 'meta' in q && q.meta.demo), known: !!live || !!h.manualPrice };
  });
  const total = rows.reduce((s, r) => s + r.value, 0), basis = rows.reduce((s, r) => s + r.basis, 0), day = rows.reduce((s, r) => s + r.day, 0);
  const shown = useCountUp(total);
  const metas = [...rows.map((r) => { const q = quotes.data?.[r.h.symbol]; return q && 'meta' in q ? q.meta : undefined; }), ...Object.values(hist.data?.metas ?? {})];

  // Portfolio value over time = Σ shares × price on each day (assuming today's holdings were held throughout).
  const series = useMemo(() => {
    const A = hist.data; if (!A) return [] as number[];
    if (!holdings.length) return A.closes.SPY ?? [];
    return A.dates.map((_, i) => holdings.reduce((s, h) => s + h.quantity * (A.closes[h.symbol]?.[i] ?? h.cost), 0));
  }, [hist.data, holdings]);
  const chg = series.length > 1 ? series[series.length - 1] / series[0] - 1 : undefined;

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <Glass className="lg:col-span-2 p-4 md:p-5 space-y-3" delay={60}>
        <div className="flex items-start gap-3 flex-wrap">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-zinc-400 flex items-center gap-2">{holdings.length ? 'My portfolio' : 'The S&P 500, via SPY'} <FreshnessBadge metas={metas} /></div>
            {holdings.length > 0 ? (
              <>
                <div className="num text-[40px] md:text-[48px] font-bold text-white leading-tight tracking-tight">{fmtMoney(shown, 2)}</div>
                <div className="flex flex-wrap gap-x-5 gap-y-0.5 text-[13px] num">
                  <span className={clsx(signClass(day), '')}>{day >= 0 ? '▲' : '▼'} {fmtMoney(Math.abs(day))} today</span>
                  <span className={signClass(total - basis)}>{total - basis >= 0 ? '+' : '−'}{fmtMoney(Math.abs(total - basis))} ({fmtPct(basis ? total / basis - 1 : 0, 1, true)}) since you bought</span>
                </div>
              </>
            ) : (
              <>
                <div className="num text-[32px] font-bold text-white leading-tight">{series.length ? fmtPrice(series[series.length - 1]) : '—'}</div>
                <p className="text-[12px] text-zinc-400 max-w-md">Add the stocks you own below and this becomes <b className="text-zinc-200">your</b> portfolio — its value, daily change and growth chart.</p>
              </>
            )}
          </div>
          <div className="ml-auto inline-flex rounded-lg overflow-hidden border border-white/10 text-[11px]">
            {(['1M', '3M', '6M', '1Y', '5Y'] as R[]).map((r) => <button key={r} onClick={() => setRange(r)} className={clsx('px-2.5 py-1', range === r ? 'bg-accent/20 text-accent' : 'text-zinc-400 hover:text-white')}>{r}</button>)}
          </div>
        </div>
        <AreaChart data={series} height={190} />
        {chg !== undefined && <div className="text-[11px] text-zinc-500">Over {range === '1M' ? 'the last month' : range === '3M' ? '3 months' : range === '6M' ? '6 months' : range === '1Y' ? 'the last year' : '5 years'}: <b className={signClass(chg)}>{fmtPct(chg, 1, true)}</b>{holdings.length ? ' (using your current holdings throughout)' : ''}</div>}
        <HoldingsEditor rows={rows} loading={quotes.loading} />
      </Glass>

      <Glass className="p-4 md:p-5" delay={120}>
        {holdings.length > 0 ? <Allocation rows={rows} total={total} /> : <Movers />}
        <div className="mt-4 pt-3 border-t border-white/5"><Mood /></div>
      </Glass>
    </div>
  );
}

type Row = { h: { id: string; symbol: string; kind: Security['kind']; quantity: number }; price: number; value: number; basis: number; known: boolean };

function Allocation({ rows, total }: { rows: Row[]; total: number }) {
  const open = useNav((s) => s.open);
  const data = [...rows].sort((a, b) => b.value - a.value).map((r) => ({ name: r.h.symbol, value: r.value, kind: r.h.kind }));
  const top = data[0];
  return (
    <>
      <SectionTitle>Where your money is</SectionTitle>
      <div className="relative h-[170px]">
        <ResponsiveContainer>
          <PieChart><Pie data={data} dataKey="value" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none">{data.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie>
            <Tooltip contentStyle={{ background: '#0e141b', border: '1px solid #3a4756', fontSize: 11, borderRadius: 8 }} formatter={(v: number) => fmtMoney(v)} /></PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"><div className="text-[10px] text-zinc-500">largest</div><div className="num text-[15px] text-white">{top?.name}</div><div className="text-[11px] text-accent">{total ? fmtPct(top.value / total, 0) : ''}</div></div>
      </div>
      <ul className="space-y-1">{data.slice(0, 6).map((d, i) => (
        <li key={d.name}><button onClick={() => open({ symbol: d.name, kind: d.kind })} className="w-full flex items-center gap-2 text-[12px] hover:text-accent"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: PIE[i % PIE.length] }} /><span className="num">{d.name}</span><span className="ml-auto num text-zinc-400">{total ? fmtPct(d.value / total, 0) : ''}</span></button></li>
      ))}</ul>
      {top && total > 0 && top.value / total > 0.4 && <p className="mt-2 text-[11px] text-sky-300/90">⚠ {top.name} is {fmtPct(top.value / total, 0)} of your money — one company having a bad year would hit hard.</p>}
      <div className="mt-3"><Btn size="xs" onClick={() => useWorkspace.getState().openFunction('PORT', undefined)}>Full risk analysis →</Btn></div>
    </>
  );
}

function Movers() {
  const open = useNav((s) => s.open);
  const watch = useUser((s) => (s.watchlists.find((w) => w.id === s.activeWatchlist) ?? s.watchlists[0])?.items ?? []);
  const q = useData(watch.length ? `home-wq:${watch.map((i) => i.symbol).join(',')}` : null, () => getQuotes(watch), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const rows = watch.map((s) => { const r = q.data?.[s.symbol]; return { s, d: r && 'data' in r ? r.data : undefined }; }).filter((r) => r.d).sort((a, b) => Math.abs(b.d!.changePct) - Math.abs(a.d!.changePct)).slice(0, 6);
  return (
    <>
      <SectionTitle>Biggest movers today</SectionTitle>
      <ul className="space-y-1.5">{rows.map(({ s, d }) => (
        <li key={s.symbol}><button onClick={() => open(s)} className="w-full flex items-center gap-2 hover:text-accent"><span className="num text-[13px] w-14 text-left text-white">{s.symbol}</span><span className="num text-zinc-400 text-[12px]">{fmtPrice(d!.price)}</span>
          <span className={clsx('ml-auto num text-[12px] px-2 py-0.5 rounded-md', signClass(d!.changePct))} style={{ background: heatColor(d!.changePct, 0.03) }}>{fmtPct(d!.changePct, 2, true)}</span></button></li>
      ))}{!rows.length && <li className="text-[12px] text-zinc-500">Loading prices…</li>}</ul>
    </>
  );
}

function HoldingsEditor({ rows, loading }: { rows: Row[]; loading: boolean }) {
  const { upsertHolding, removeHolding } = useUser.getState();
  const open = useNav((s) => s.open);
  const [adding, setAdding] = useState(false);
  const [sym, setSym] = useState(''); const [qty, setQty] = useState(10); const [cost, setCost] = useState(0);
  const add = () => {
    const s = sym.trim().toUpperCase(); if (!s || qty <= 0) return;
    const sec = toSecurity(s);
    upsertHolding({ id: uid(), symbol: s, kind: sec.kind, assetClass: sec.kind === 'crypto' ? 'crypto' : 'equity', quantity: qty, cost });
    setSym(''); setQty(10); setCost(0); setAdding(false);
  };
  return (
    <div className="space-y-2 pt-1 border-t border-white/5">
      <div className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-[0.18em] text-zinc-500">{rows.length ? 'Your holdings' : 'Add what you own'}</span>
        <Btn size="xs" className="ml-auto" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ Add a stock I own'}</Btn>
        {!rows.length && <Btn size="xs" variant="ghost" onClick={() => useUser.getState().setHoldings(EXAMPLE_HOLDINGS.map((h) => ({ ...h, id: uid() })))}>Load an example</Btn>}
      </div>
      {adding && (
        <div className="flex flex-wrap gap-2 items-end rounded-xl p-2.5 bg-black/30 border border-white/10">
          <label className="text-[11px] text-zinc-400">Ticker<Input value={sym} onChange={(e) => setSym(e.target.value)} placeholder="e.g. AAPL" className="block w-28" /></label>
          <label className="text-[11px] text-zinc-400">Shares<NumInput value={qty} onChange={setQty} /></label>
          <label className="text-[11px] text-zinc-400">Price you paid per share<NumInput value={cost} onChange={setCost} /></label>
          <Btn variant="primary" onClick={add} disabled={!sym.trim()}>Save</Btn>
          <span className="text-[10px] text-zinc-500 w-full">Saved only in this browser. A rough average price is fine — you can edit it later.</span>
        </div>
      )}
      {rows.length > 0 && (
        <table className="w-full text-[12px]">
          <thead><tr className="text-[10px] uppercase text-zinc-500 text-right"><th className="text-left font-normal">Stock</th><th className="font-normal">Shares</th><th className="font-normal">Price</th><th className="font-normal">Value</th><th className="font-normal">Gain</th><th /></tr></thead>
          <tbody>{rows.map((r) => { const g = r.basis ? r.value / r.basis - 1 : 0; return (
            <tr key={r.h.id} className="border-t border-white/5 num text-right">
              <td className="text-left py-1"><button className="text-accent hover:underline" onClick={() => open({ symbol: r.h.symbol, kind: r.h.kind })}>{r.h.symbol}</button></td>
              <td>{r.h.quantity}</td><td>{r.known ? fmtPrice(r.price) : '—'}</td><td>{fmtMoney(r.value)}</td>
              <td className={signClass(g)}>{r.known ? fmtPct(g, 1, true) : '—'}</td>
              <td><button className="text-zinc-600 hover:text-slate-400 px-1" title="Remove" onClick={() => removeHolding(r.h.id)}>×</button></td>
            </tr>); })}</tbody>
        </table>
      )}
      {rows.some((r) => !r.known) && !loading && <p className="text-[11px] text-sky-300">Some holdings have no live price yet — add your free key above to fill them in.</p>}
    </div>
  );
}

/* ----------------------------- Market pulse ----------------------------- */
function PulseTile({ sec, label, q, delay }: { sec: Security; label: string; q?: { price: number; changePct: number }; delay: number }) {
  const open = useNav((s) => s.open);
  const c = useData(`pulse:${sec.symbol}`, () => getCandles(sec, '1M', '1day'), { maxAgeMs: 30 * 60_000 });
  const up = (q?.changePct ?? 0) >= 0;
  return (
    <button onClick={() => open(sec)} className="glass spot glass-hover rise text-left p-3 flex flex-col gap-1" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center text-[11px] text-zinc-400"><span>{label}</span><span className="ml-auto num text-zinc-600">{sec.symbol}</span></div>
      <div className="flex items-end gap-2">
        <div className="min-w-0"><div className="num text-[17px] text-white leading-tight">{q ? fmtPrice(q.price) : '—'}</div>
          <div className={clsx('num text-[12px]', up ? 'text-up' : 'text-down', q && (up ? 'glow-up' : 'glow-down'))}>{q ? `${up ? '▲' : '▼'} ${fmtPct(Math.abs(q.changePct), 2)}` : ''}</div></div>
        <div className="ml-auto">{c.data ? <MiniArea data={c.data.data.map((k) => k.close)} /> : <div className="skeleton w-[110px] h-[34px]" />}</div>
      </div>
    </button>
  );
}

function MarketPulse() {
  const q = useData('home-pulse', () => getQuotes(PULSE.map((p) => p.sec)), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const metas = PULSE.map((m) => { const r = q.data?.[m.sec.symbol]; return r && 'meta' in r ? r.meta : undefined; });
  return (
    <section>
      <SectionTitle right={<span className="flex items-center gap-2 text-[10px] text-zinc-500">{q.data && allLive(metas) ? <><span className="live-dot" />updates every minute</> : <FreshnessBadge metas={metas} demoText="DEMO prices" />}</span>}>Market pulse · last month</SectionTitle>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {PULSE.map((p, i) => { const r = q.data?.[p.sec.symbol]; return <PulseTile key={p.sec.symbol} sec={p.sec} label={p.label} q={r && 'data' in r ? r.data : undefined} delay={i * 35} />; })}
      </div>
      <p className="text-[10px] text-zinc-600 mt-1.5">Stock indexes are shown through the funds that track them (SPY, QQQ, DIA, IWM, TLT).</p>
    </section>
  );
}

/* ----------------------------- Watchlist heatmap & news ----------------------------- */
function WatchHeat() {
  const open = useNav((s) => s.open);
  const { watchlists, activeWatchlist, removeFromWatchlist } = useUser();
  const list = watchlists.find((w) => w.id === activeWatchlist) ?? watchlists[0];
  const items = list?.items ?? [];
  const q = useData(items.length ? `home-wq:${items.map((i) => i.symbol).join(',')}` : null, () => getQuotes(items), { refreshMs: 60_000, maxAgeMs: 30_000 });
  return (
    <Glass className="p-4 h-full" delay={100}>
      <SectionTitle right={<Btn size="xs" variant="ghost" onClick={() => useWorkspace.getState().openFunction('W', undefined)}>Edit list</Btn>}>Stocks I'm watching · today's move</SectionTitle>
      {!items.length && <p className="text-[12px] text-zinc-400">Look up a company above and tap “☆ Watch this”.</p>}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
        {items.map((s) => { const r = q.data?.[s.symbol]; const d = r && 'data' in r ? r.data : undefined; return (
          <div key={s.symbol} className="group relative rounded-xl p-2.5 border border-white/5 hover:border-white/25 transition-colors cursor-pointer" style={{ background: d ? heatColor(d.changePct, 0.03) : 'rgba(255,255,255,.03)' }} onClick={() => open(s)}>
            <button className="absolute top-1 right-1.5 text-zinc-500 opacity-0 group-hover:opacity-100 hover:text-slate-400" title="Stop watching" onClick={(e) => { e.stopPropagation(); removeFromWatchlist(list.id, s.symbol); }}>×</button>
            <div className="num text-[13px] text-white font-semibold">{s.symbol}</div>
            <div className="num text-[11px] text-zinc-300">{d ? fmtPrice(d.price) : '—'}</div>
            <div className={clsx('num text-[13px] font-semibold', d && d.changePct >= 0 ? 'text-sky-300' : 'text-slate-300')}>{d ? fmtPct(d.changePct, 2, true) : ''}</div>
          </div>); })}
      </div>
    </Glass>
  );
}

function NewsFeed() {
  const n = useData('home-news', () => getNews(), { refreshMs: 10 * 60_000, maxAgeMs: 5 * 60_000 });
  return (
    <Glass className="p-4 h-full" delay={140}>
      <SectionTitle right={<FreshnessBadge metas={[n.data?.meta]} demoText="DEMO headlines" />}>Market news</SectionTitle>
      <ul className="space-y-2.5">
        {(n.data?.data ?? []).slice(0, 6).map((x) => (
          <li key={x.id}><a href={x.url} target="_blank" rel="noreferrer noopener" className="text-[12px] text-zinc-200 hover:text-accent leading-snug block">{x.headline}</a><div className="text-[10px] text-zinc-500">{x.source} · {timeAgo(x.datetime)}</div></li>
        ))}
        {!n.data && !n.error && [0, 1, 2, 3].map((i) => <li key={i} className="skeleton h-8" />)}
        {!!n.error && !n.data && <li className="text-[12px] text-zinc-500">News needs a free Finnhub key (see setup above).</li>}
      </ul>
    </Glass>
  );
}

/** "Market mood": how many of the market-pulse tiles are up today and by how much. Just a fun at-a-glance read. */
function Mood() {
  const q = useData('home-pulse', () => getQuotes(PULSE.map((p) => p.sec)), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const ch = PULSE.map((p) => { const r = q.data?.[p.sec.symbol]; return r && 'data' in r ? r.data.changePct : undefined; }).filter((x): x is number => typeof x === 'number');
  if (!ch.length) return <div className="skeleton h-24" />;
  const avg = ch.reduce((a, b) => a + b, 0) / ch.length, up = ch.filter((x) => x > 0).length;
  const v = Math.max(0, Math.min(1, 0.5 + avg / 0.03));
  const label = v < 0.2 ? 'Fearful' : v < 0.4 ? 'Cautious' : v < 0.6 ? 'Neutral' : v < 0.8 ? 'Upbeat' : 'Euphoric';
  return <><SectionTitle>Market mood today</SectionTitle><MoodGauge value={v} label={label} sub={`${up} of ${ch.length} markets up · average ${fmtPct(avg, 2, true)}`} /></>;
}
