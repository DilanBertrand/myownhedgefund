/** A one-page, plain-English report on a single stock or coin. */
import { useState } from 'react';
import { clsx } from 'clsx';
import { useData } from '../../lib/data/useData';
import { getQuote, getProfile, getMetrics, getCandles, getNews, getDescription } from '../../lib/data/market';
import type { Security } from '../../lib/data/types';
import { PriceChart } from '../PriceChart';
import { Btn, Badge, Tabs } from '../ui';
import { Meter } from './visuals';
import { ScoreRing } from './fx';
import { FreshnessBadge } from '../data';
import { useOffline } from '../../lib/offline/offline';
import { sma } from '../../lib/quant';
import { Info, Summary } from '../learn';
import { SourceBadge, DataState, Skeleton } from '../data';
import { reportCard, rangePosition, type Tone } from '../../lib/learn/reportCard';
import { fmtPrice, fmtPct, signClass, fmtMoney, isNum } from '../../lib/format';
import { useUser } from '../../store/user';
import { useNav } from '../../store/nav';
import { useWorkspace } from '../../store/workspace';

const TONE: Record<Tone, string> = { good: 'bg-sky-500/15 text-sky-300 border-sky-600/40', ok: 'bg-sky-500/10 text-sky-300 border-sky-700/40', warn: 'bg-sky-500/15 text-sky-300 border-sky-600/40', na: 'bg-zinc-700/20 text-zinc-300 border-zinc-600/40' };
type R = '1M' | '6M' | '1Y' | '5Y';

export function StockReport({ sec }: { sec: Security }) {
  const close = useNav((s) => s.close);
  const [range, setRange] = useState<R>('1Y');
  const [ctype, setCtype] = useState<'area' | 'candle'>('area');
  const [ma, setMa] = useState(false);
  const isEq = sec.kind === 'equity';
  const q = useData(`quote:${sec.kind}:${sec.symbol}`, () => getQuote(sec), { refreshMs: 30_000, maxAgeMs: 20_000 });
  const prof = useData(isEq ? `profile:${sec.symbol}` : null, () => getProfile(sec.symbol), { maxAgeMs: 3_600_000 });
  const met = useData(isEq ? `metrics:${sec.symbol}` : null, () => getMetrics(sec.symbol), { maxAgeMs: 3_600_000 });
  const desc = useData(isEq ? `desc:${sec.symbol}` : null, () => getDescription(sec.symbol), { maxAgeMs: 3_600_000 });
  const news = useData(isEq ? `news:${sec.symbol}` : null, () => getNews(sec.symbol), { maxAgeMs: 600_000 });
  const candles = useData(`candles:${sec.kind}:${sec.symbol}:${range}`, () => getCandles(sec, range, '1day'), { maxAgeMs: 600_000 });
  const { watchlists, activeWatchlist, addToWatchlist, removeFromWatchlist } = useUser();
  const list = watchlists.find((w) => w.id === activeWatchlist) ?? watchlists[0];
  const watching = !!list?.items.some((i) => i.symbol === sec.symbol);
  const go = (fn: string) => useWorkspace.getState().openFunction(fn, sec);

  const quote = q.data?.data, m = met.data?.data, p = prof.data?.data;
  const cards = m ? reportCard(m) : [];
  const pos = rangePosition(quote?.price, m?.low52, m?.high52);
  const anyDemo = !!(q.data?.meta.demo || met.data?.meta.demo);
  const online = useOffline((st) => st.online);

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Btn onClick={close}>← Back to Home</Btn>
        <div className="ml-auto flex gap-2">
          <Btn onClick={() => (watching ? removeFromWatchlist(list.id, sec.symbol) : addToWatchlist(list.id, sec))}>{watching ? '★ Watching' : '☆ Watch this'}</Btn>
        </div>
      </div>

      <header className="flex items-start gap-3">
        {p?.logo && <img src={p.logo} alt="" className="w-12 h-12 rounded-lg bg-white/90 object-contain" />}
        <div className="flex-1 min-w-0">
          <h1 className="text-[26px] text-white font-bold tracking-tight truncate">{p?.name ?? sec.name ?? sec.symbol} <span className="num text-accent text-[16px]">{sec.symbol}</span></h1>
          <div className="text-[12px] text-muted">{[p?.exchange, p?.sector, p?.country].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="text-right">
          {quote ? <><div className={clsx("num text-[38px] font-bold text-white leading-none", quote.change > 0 ? "glow-up" : quote.change < 0 ? "glow-down" : "")}>{fmtPrice(quote.price)}</div>
            <div className={clsx('num text-[13px]', signClass(quote.change))}>{quote.change >= 0 ? '▲' : '▼'} {fmtPrice(Math.abs(quote.change))} ({fmtPct(quote.changePct, 2, true)}) today</div></>
            : q.error ? <span className="text-[12px] text-slate-300">No price</span> : <div className="skeleton w-24 h-8" />}
        </div>
      </header>
      {!anyDemo && (q.data?.meta.snapshot || q.data?.meta.stale) && <div className="text-[12px] rounded border border-blue-800/60 bg-blue-950/30 text-zinc-300 px-3 py-1.5 flex items-center gap-2"><FreshnessBadge metas={[q.data?.meta, met.data?.meta]} /> <span>{!online ? 'You are offline — these are real numbers saved on this device.' : q.data?.meta.stale ? 'Live sources could not be reached — showing the copy saved on this device.' : sec.kind === 'crypto' ? 'Live prices could not be reached — showing the last saved prices.' : 'Real prices from the last market close (add a free key for live prices).'}{isEq && met.data?.meta.snapshot ? ' Company figures come from SEC filings.' : ''}</span></div>}
      {anyDemo && <div className="text-[12px] rounded border border-sky-700/50 bg-sky-950/30 text-sky-200 px-3 py-1.5"><Badge tone="demo">DEMO</Badge> These numbers are made up. Add your free key on the Home page to see the real ones.</div>}
      {!!q.error && !q.data && <DataState error={q.error} onRetry={q.reload} what={`price for ${sec.symbol}`} />}

      <section className="glass p-4 space-y-2 rise">
        <div className="flex items-center"><h2 className="text-[13px] text-zinc-300 font-semibold">Price history</h2>
          <div className="ml-auto flex gap-2 items-center"><Tabs value={ctype} onChange={setCtype} options={[{ value: 'area', label: 'Line' }, { value: 'candle', label: 'Candles' }]} /><Btn size="xs" variant={ma ? 'primary' : 'default'} onClick={() => setMa(!ma)} title="Show the 50-day (cyan) and 200-day (pink) average price lines">Trend lines</Btn><Tabs value={range} onChange={setRange} options={(['1M', '6M', '1Y', '5Y'] as R[]).map((r) => ({ value: r, label: r }))} /></div></div>
        <div className="h-[300px]">
          {candles.data ? <PriceChart key={ctype} candles={candles.data.data} type={ctype} showVolume={false} overlays={ma ? [{ id: 'sma50', values: sma(candles.data.data.map((k) => k.close), 50), color: '#7cc4ff', width: 1.5, title: '50-day' }, { id: 'sma200', values: sma(candles.data.data.map((k) => k.close), 200), color: '#c9d4e3', width: 1.5, title: '200-day' }] : []} />
            : candles.error ? <DataState error={candles.error} onRetry={candles.reload} what="price history" /> : <Skeleton rows={6} />}
        </div>
        {candles.data && candles.data.data.length > 1 && (() => { const c = candles.data.data, ch = c[c.length - 1].close / c[0].close - 1;
          return <p className="text-[12px] text-zinc-300">Over the last {range === '1M' ? 'month' : range === '6M' ? '6 months' : range === '1Y' ? 'year' : '5 years'} the price {ch >= 0 ? 'rose' : 'fell'} <b className={signClass(ch)}>{fmtPct(Math.abs(ch), 1)}</b>. {candles.data.meta.demo && <b className="text-sky-300">(DEMO data)</b>}</p>; })()}
      </section>

      {isEq && (
        <section className="space-y-2">
          <div className="flex items-baseline gap-2"><h2 className="text-[15px] text-white font-semibold">Report card</h2><span className="text-[11px] text-muted">How the numbers compare with typical companies — not a buy or sell signal</span></div>
          {!!met.error && !m && <DataState error={met.error} onRetry={met.reload} what="company numbers" />}
          {!m && !met.error && <Skeleton rows={4} />}
          {cards.length > 0 && (
            <div className="glass spot p-4 flex items-center gap-5 flex-wrap">
              <ScoreRing score={(cards.reduce((a, c) => a + ({ good: 1, ok: 0.6, warn: 0.2, na: 0.5 }[c.tone]), 0) / cards.length) * 100} label="checklist" />
              <div className="flex-1 min-w-[240px]"><div className="text-[11px] uppercase tracking-[0.18em] text-zinc-400 mb-1">At a glance</div><p className="text-[13px] text-zinc-200 leading-relaxed">{summaryLine(cards)}</p>
                <p className="text-[10px] text-zinc-500 mt-1">The score only counts how many basic checks look healthy. It is not a prediction or a recommendation.</p></div>
            </div>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {cards.map((c) => (
              <div key={c.key} className="glass p-4 space-y-1.5">
                <div className="flex items-center text-[12px] text-zinc-400">{c.title}{c.info && <span className="ml-1"><Info id={c.info} /></span>}</div>
                <div className="num text-[26px] font-semibold text-white">{c.value}</div><Meter value={c.meter} tone={c.tone} />
                <span className={clsx('inline-block text-[11px] px-2 py-0.5 rounded-full border', TONE[c.tone])}>{c.label}</span>
                <p className="text-[12px] text-zinc-400 leading-relaxed">{c.text}</p>
              </div>
            ))}
          </div>
          {isNum(m?.targetPrice) && quote && (
            <div className="glass p-4 space-y-1"><div className="text-[12px] text-zinc-400">What analysts think it is worth (average target)</div>
              <div className="flex items-baseline gap-3"><span className="num text-[22px] text-white">{fmtPrice(m!.targetPrice)}</span><span className={clsx('num text-[13px]', signClass(m!.targetPrice! / quote.price - 1))}>{fmtPct(m!.targetPrice! / quote.price - 1, 1, true)} vs today's price</span></div>
              <p className="text-[11px] text-zinc-500">Analysts are often too optimistic and targets change often — treat this as one opinion, not a promise.</p></div>
          )}
          {pos !== undefined && m?.low52 && m.high52 && (
            <div className="glass p-4 space-y-1">
              <div className="text-[12px] text-zinc-400">Where today's price sits in its 52-week range <Info id="52w" /></div>
              <div className="relative h-2 bg-ink rounded-full border border-line"><div className="absolute -top-1 w-3 h-4 rounded bg-accent" style={{ left: `calc(${pos * 100}% - 6px)` }} /></div>
              <div className="flex justify-between text-[11px] num text-muted"><span>Low {fmtPrice(m.low52)}</span><span className="text-zinc-300">{pos < 0.25 ? 'near its yearly low' : pos > 0.75 ? 'near its yearly high' : 'in the middle of its range'}</span><span>High {fmtPrice(m.high52)}</span></div>
            </div>
          )}
        </section>
      )}

      {!isEq && <Summary lines={[`${sec.symbol} is a ${sec.kind === 'crypto' ? 'cryptocurrency. Its price can swing 5–10% in a day, and there are no profits or earnings to value it by — so treat any position as high-risk money.' : sec.kind}.`]} />}

      {isEq && (desc.data || news.data) && (
        <div className="grid md:grid-cols-2 gap-3">
          {desc.data && <section className="glass p-4 rise"><h2 className="text-[13px] text-zinc-300 font-semibold mb-1">What the company does</h2><p className="text-[12px] text-zinc-400 leading-relaxed line-clamp-[10]">{desc.data.data}</p></section>}
          {news.data && <section className="glass p-4 rise"><h2 className="text-[13px] text-zinc-300 font-semibold mb-1">Latest news</h2>
            <ul className="space-y-1.5">{news.data.data.slice(0, 5).map((n) => <li key={n.id}><a href={n.url} target="_blank" rel="noreferrer noopener" className="text-[12px] text-sky-300 hover:underline">{n.headline}</a><div className="text-[10px] text-muted">{n.source} · {new Date(n.datetime).toLocaleDateString()}</div></li>)}</ul></section>}
        </div>
      )}

      <section className="glass p-4 space-y-2 rise">
        <h2 className="text-[13px] text-zinc-300 font-semibold">Want to dig deeper?</h2>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => go('GP')}>Full chart with indicators</Btn>
          {isEq && <><Btn onClick={() => go('FA')}>Income &amp; balance sheet</Btn><Btn onClick={() => go('DCF')}>What is it worth? (calculator)</Btn><Btn onClick={() => go('RV')}>Compare with rivals</Btn><Btn onClick={() => go('EE')}>Earnings history</Btn></>}
          {sec.kind === 'crypto' && <Btn onClick={() => go('DEPTH')}>Live order book</Btn>}
        </div>
      </section>
      <div className="flex gap-2 text-[11px] text-muted items-center">{q.data && <SourceBadge meta={q.data.meta} />}{m?.marketCap ? <span>Market value {fmtMoney(m.marketCap < 1e7 ? m.marketCap * 1e6 : m.marketCap)}</span> : null}</div>
    </div>
  );
}

function summaryLine(cards: ReturnType<typeof reportCard>): string {
  const good = cards.filter((c) => c.tone === 'good').map((c) => c.title.toLowerCase());
  const warn = cards.filter((c) => c.tone === 'warn').map((c) => c.title.toLowerCase());
  return `${good.length ? `Strengths on this checklist: ${good.join(', ')}. ` : ''}${warn.length ? `Things to look into: ${warn.join(', ')}. ` : ''}${!good.length && !warn.length ? 'Nothing stands out either way on these basic checks. ' : ''}These are rules of thumb — always read about the business before deciding.`;
}
