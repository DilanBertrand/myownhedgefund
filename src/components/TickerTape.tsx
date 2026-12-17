/**
 * Scrolling ticker tape: major indices (via ETFs), BTC/ETH (live WebSocket),
 * DXY (computed from ECB rates), gold, oil, US 10Y yield and VIX.
 * Items without a working source show "—" with the reason on hover — never fake numbers.
 */
import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { getQuotes, getYieldCurves, fx, binance } from '../lib/data/market';
import { dxyFromRates } from '../lib/quant/fx';
import { fmtPrice, fmtPct } from '../lib/format';
import { useWorkspace } from '../store/workspace';
import { useSettings } from '../store/settings';
import type { Security } from '../lib/data/types';

interface TapeItem { key: string; label: string; title: string; price?: number; changePct?: number; change?: number; note?: string; sec?: Security; unit?: string; live?: boolean }

const EQUITY_ITEMS: { key: string; label: string; symbol: string; title: string }[] = [
  { key: 'SPY', label: 'S&P 500', symbol: 'SPY', title: 'S&P 500 via the SPY ETF' },
  { key: 'QQQ', label: 'NASDAQ 100', symbol: 'QQQ', title: 'Nasdaq-100 via the QQQ ETF' },
  { key: 'DIA', label: 'DOW', symbol: 'DIA', title: 'Dow Jones Industrial Average via the DIA ETF' },
  { key: 'IWM', label: 'RUSSELL 2K', symbol: 'IWM', title: 'Russell 2000 small caps via the IWM ETF' },
  { key: 'VIXY', label: 'VIX*', symbol: 'VIXY', title: 'Volatility proxy: VIXY ETF (VIX futures). The VIX index itself has no free browser feed.' },
  { key: 'USO', label: 'OIL*', symbol: 'USO', title: 'Crude oil proxy: USO ETF (oil futures fund)' },
];

export function TickerTape() {
  const [items, setItems] = useState<Record<string, TapeItem>>({});
  const keys = useSettings((s) => s.keys);
  const flash = useRef<Record<string, 'up' | 'down' | undefined>>({});

  const put = (it: TapeItem) => setItems((s) => {
    const prev = s[it.key];
    if (prev?.price !== undefined && it.price !== undefined && it.price !== prev.price) flash.current[it.key] = it.price > prev.price ? 'up' : 'down';
    return { ...s, [it.key]: { ...prev, ...it } };
  });

  // Equity ETFs (needs a key; DEMO results are not shown on the tape)
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const secs = EQUITY_ITEMS.map((e) => ({ symbol: e.symbol, kind: 'equity' as const }));
      const r = await getQuotes(secs);
      if (!alive) return;
      for (const e of EQUITY_ITEMS) {
        const q = r[e.symbol];
        if (q && 'data' in q && !q.meta.demo) put({ key: e.key, label: e.label, title: `${e.title} · ${q.meta.source}`, price: q.data.price, changePct: q.data.changePct, sec: { symbol: e.symbol, kind: 'equity' } });
        else put({ key: e.key, label: e.label, title: `${e.title} — add a free Finnhub/Twelve Data key in Settings`, note: 'key?', sec: { symbol: e.symbol, kind: 'equity' } });
      }
    };
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [keys]);

  // Crypto + gold token, live over WebSocket
  useEffect(() => {
    const meta: Record<string, { key: string; label: string; title: string; sec: Security }> = {
      BTCUSDT: { key: 'BTC', label: 'BTC', title: 'Bitcoin / USDT — Binance live', sec: { symbol: 'BTC', kind: 'crypto' } },
      ETHUSDT: { key: 'ETH', label: 'ETH', title: 'Ether / USDT — Binance live', sec: { symbol: 'ETH', kind: 'crypto' } },
      PAXGUSDT: { key: 'GOLD', label: 'GOLD*', title: 'Gold proxy: PAX Gold token (each token is backed by 1 troy oz) — Binance live', sec: { symbol: 'PAXG', kind: 'crypto' } },
    };
    binance.ticker24(['BTC', 'ETH', 'PAXG']).then((qs) => qs.forEach((q) => { const m = meta[`${q.symbol}USDT`]; if (m) put({ ...m, price: q.price, changePct: q.changePct, live: true }); }))
      .catch(() => Object.values(meta).forEach((m) => put({ ...m, note: 'n/a', title: `${m.title} — Binance unreachable from this network` })));
    const close = binance.stream(Object.keys(meta).map((p) => `${p.toLowerCase()}@miniTicker`), (_s, d) => {
      const x = d as { s: string; c: string; o: string };
      const m = meta[x.s];
      if (m) put({ ...m, price: +x.c, changePct: +x.c / +x.o - 1, live: true });
    });
    return close;
  }, []);

  // DXY and FX from ECB reference rates; US 10Y from the Treasury curve
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const latest = await fx.latest('USD');
        const d = new Date(latest.date); d.setUTCDate(d.getUTCDate() - 7);
        const ts = await Promise.all(['EUR', 'JPY', 'GBP', 'CAD', 'SEK', 'CHF'].map((c) => fx.timeSeries('USD', c, d.toISOString().slice(0, 10))));
        const prevRates: Record<string, number> = {};
        ['EUR', 'JPY', 'GBP', 'CAD', 'SEK', 'CHF'].forEach((c, i) => { const s = ts[i]; prevRates[c] = s[s.length - 2]?.value ?? s[s.length - 1]?.value; });
        const now = dxyFromRates(latest.rates), prev = dxyFromRates(prevRates);
        if (!alive) return;
        put({ key: 'DXY', label: 'DXY', title: `US Dollar Index computed from ECB reference rates (${latest.date})`, price: now, changePct: now / prev - 1 });
        const eur = 1 / latest.rates.EUR, eurPrev = 1 / prevRates.EUR;
        put({ key: 'EURUSD', label: 'EURUSD', title: `Euro in dollars, ECB fix ${latest.date}`, price: eur, changePct: eur / eurPrev - 1, sec: { symbol: 'EURUSD', kind: 'fx' } });
        put({ key: 'USDJPY', label: 'USDJPY', title: `Dollar in yen, ECB fix ${latest.date}`, price: latest.rates.JPY, changePct: latest.rates.JPY / prevRates.JPY - 1, sec: { symbol: 'USDJPY', kind: 'fx' } });
      } catch {
        if (alive) put({ key: 'DXY', label: 'DXY', title: 'ECB rates unavailable', note: 'n/a' });
      }
      try {
        const c = await getYieldCurves();
        const get = (i: number) => c.data[i]?.points.find((p) => p.tenor === '10Y')?.y;
        if (!alive) return;
        if (c.meta.demo) put({ key: 'US10Y', label: 'US10Y', title: 'Treasury data unavailable (see YCRV for details)', note: 'n/a', sec: { symbol: 'US10Y', kind: 'rate' } });
        else put({ key: 'US10Y', label: 'US10Y', title: `US 10-year Treasury yield (%) — ${c.meta.source}, ${c.data[0].date}`, price: get(0), change: (get(0) ?? 0) - (get(1) ?? 0), unit: '%', sec: { symbol: 'US10Y', kind: 'rate' } });
      } catch {
        if (alive) put({ key: 'US10Y', label: 'US10Y', title: 'Treasury data unavailable', note: 'n/a' });
      }
    })();
    return () => { alive = false; };
  }, [keys]);

  const order = ['SPY', 'QQQ', 'DIA', 'IWM', 'VIXY', 'BTC', 'ETH', 'DXY', 'EURUSD', 'USDJPY', 'GOLD', 'USO', 'US10Y'];
  const list = order.map((k) => items[k]).filter(Boolean);
  const open = (it: TapeItem) => { if (it.sec) useWorkspace.getState().openFunction(it.sec.kind === 'rate' ? 'YCRV' : 'GP', it.sec); };

  const row = (dup: boolean) => list.map((it) => {
    const f = !dup ? flash.current[it.key] : undefined;
    if (f) setTimeout(() => { flash.current[it.key] = undefined; }, 900);
    const up = (it.unit === '%' ? it.change : it.changePct) ?? 0;
    return (
      <button key={`${it.key}${dup ? '-d' : ''}`} title={it.title} onClick={() => open(it)} tabIndex={dup ? -1 : 0}
        className={clsx('inline-flex items-baseline gap-1.5 px-3 border-r border-line/60 hover:bg-panel2', f === 'up' && 'flash-up', f === 'down' && 'flash-down')}>
        <span className="text-[10px] font-semibold text-accent/90">{it.label}</span>
        {it.note ? <span className="text-[10px] text-zinc-600">{it.note}</span> : (
          <>
            <span className="num text-[11px] text-zinc-100">{it.unit === '%' ? `${it.price?.toFixed(3)}%` : fmtPrice(it.price)}</span>
            <span className={clsx('num text-[10px]', up > 0 ? 'text-up' : up < 0 ? 'text-down' : 'text-zinc-400')}>
              {it.unit === '%' ? `${(up * 100).toFixed(1)}bp` : fmtPct(it.changePct, 2, true)}
            </span>
            {it.live && <span className="w-1 h-1 rounded-full bg-up self-center" title="Live" />}
          </>
        )}
      </button>
    );
  });

  return (
    <div className="h-[22px] border-b border-line bg-[#090c10] overflow-hidden whitespace-nowrap relative" aria-label="Market ticker tape">
      <div className="marquee inline-flex h-full items-center">{row(false)}{row(true)}</div>
    </div>
  );
}
