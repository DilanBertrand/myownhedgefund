/**
 * DEPTH — live order book, depth chart and trade tape for a Binance pair.
 * Snapshot via REST, then updates via the WebSocket `depth20@100ms` and `trade` streams.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { binance, demo } from '../../lib/data/market';
import { useSettings } from '../../store/settings';
import { useSec } from '../shared';
import { Badge, Stat } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { Summary, LearnNote, Info } from '../../components/learn';
import { DataState, Skeleton } from '../../components/data';
import { fmtMoney, fmtPct, fmtPrice } from '../../lib/format';
import { mulberry32, hashStr } from '../../lib/data/util';

type Lvl = [number, number]; // [price, quantity]
interface Book { bids: Lvl[]; asks: Lvl[] }
interface Trade { id: number; p: number; q: number; t: number; sell: boolean }

/** Synthetic book used only when Binance is unreachable and DEMO fallback is on. */
function demoBook(sym: string): Book {
  const mid = demo.quote(sym).price, r = mulberry32(hashStr(sym) + Math.floor(Date.now() / 2000));
  const tick = mid * 0.00005;
  const side = (dir: 1 | -1): Lvl[] => Array.from({ length: 20 }, (_, i) => [mid + dir * tick * (i + 1 + r()), +(r() * 3 * (1 + i / 6)).toFixed(4)]);
  return { bids: side(-1), asks: side(1) };
}

export default function DEPTH() {
  const sec = useSec({ symbol: 'BTC', kind: 'crypto' });
  const sym = sec.symbol.replace(/USDT$/, '');
  const demoOk = useSettings((s) => s.demoFallback);
  const [book, setBook] = useState<Book>();
  const [trades, setTrades] = useState<Trade[]>([]);
  const [status, setStatus] = useState<'connecting' | 'live' | 'reconnecting' | 'down' | 'demo'>('connecting');
  const [err, setErr] = useState<unknown>();
  const [nonce, setNonce] = useState(0);
  const buf = useRef<Trade[]>([]);

  useEffect(() => {
    let alive = true, demoTimer: ReturnType<typeof setInterval> | undefined;
    setBook(undefined); setTrades([]); setErr(undefined); setStatus('connecting'); buf.current = [];
    const parse = (l: [string, string][]): Lvl[] => l.map(([p, q]) => [+p, +q]);
    binance.depth(sym, 50).then((d) => { if (alive) setBook({ bids: parse(d.bids), asks: parse(d.asks) }); }).catch((e) => {
      if (!alive) return;
      if (demoOk) {
        setStatus('demo'); setBook(demoBook(sym));
        demoTimer = setInterval(() => setBook(demoBook(sym)), 2000);
      } else setErr(e);
    });
    binance.trades(sym, 40).then((t) => { if (alive) setTrades(t.reverse().map((x) => ({ id: x.id, p: +x.price, q: +x.qty, t: x.time, sell: x.isBuyerMaker }))); }).catch(() => {});
    const close = binance.stream([`${binance.pair(sym).toLowerCase()}@depth20@100ms`, `${binance.pair(sym).toLowerCase()}@trade`], (s, d) => {
      if (!alive) return;
      if (s.endsWith('@trade')) {
        const x = d as { t: number; p: string; q: string; T: number; m: boolean };
        buf.current.unshift({ id: x.t, p: +x.p, q: +x.q, t: x.T, sell: x.m });
      } else {
        const x = d as { bids: [string, string][]; asks: [string, string][] };
        setBook({ bids: parse(x.bids), asks: parse(x.asks) });
      }
    }, (st) => { if (alive) setStatus((cur) => (cur === 'demo' ? cur : st)); });
    // batch trade updates to ~4 renders a second
    const flush = setInterval(() => { if (buf.current.length) { const b = buf.current; buf.current = []; setTrades((t) => [...b, ...t].slice(0, 60)); } }, 250);
    return () => { alive = false; close(); clearInterval(flush); clearInterval(demoTimer); };
  }, [sym, demoOk, nonce]);

  const m = useMemo(() => {
    if (!book?.bids.length || !book.asks.length) return undefined;
    const bids = [...book.bids].sort((a, b) => b[0] - a[0]), asks = [...book.asks].sort((a, b) => a[0] - b[0]);
    const bb = bids[0][0], ba = asks[0][0], mid = (bb + ba) / 2;
    // Cumulative size from the best price outwards = the "depth" curve.
    let c = 0; const cb = bids.map(([p, q]) => ({ p, bid: (c += q), ask: undefined as number | undefined }));
    c = 0; const ca = asks.map(([p, q]) => ({ p, ask: (c += q), bid: undefined as number | undefined }));
    const within = (pct: number) => {
      const b = bids.filter(([p]) => p >= mid * (1 - pct)).reduce((s, [p, q]) => s + p * q, 0);
      const a = asks.filter(([p]) => p <= mid * (1 + pct)).reduce((s, [p, q]) => s + p * q, 0);
      return { b, a, imb: (b - a) / (b + a || 1) };
    };
    const maxQ = Math.max(...bids.slice(0, 15).map((x) => x[1]), ...asks.slice(0, 15).map((x) => x[1]));
    return { bids, asks, bb, ba, mid, spread: ba - bb, spreadBps: ((ba - bb) / mid) * 1e4, chart: [...cb.reverse(), ...ca], w: within(0.001), maxQ };
  }, [book]);

  const flow = useMemo(() => {
    const buy = trades.filter((t) => !t.sell).reduce((s, t) => s + t.p * t.q, 0), sell = trades.filter((t) => t.sell).reduce((s, t) => s + t.p * t.q, 0);
    return { buy, sell };
  }, [trades]);

  if (err) return <div className="p-2"><DataState error={err} onRetry={() => setNonce((n) => n + 1)} what="the Binance order book" /></div>;
  if (!m) return <div className="p-2"><Skeleton rows={10} /></div>;
  const Row = ({ l, side }: { l: Lvl; side: 'b' | 'a' }) => (
    <div className="relative grid grid-cols-3 text-[11px] num px-1 leading-[17px]">
      <div className={`absolute inset-y-0 ${side === 'b' ? 'right-0 bg-up/15' : 'right-0 bg-down/15'}`} style={{ width: `${Math.min(100, (l[1] / m.maxQ) * 100)}%` }} />
      <span className={`relative ${side === 'b' ? 'text-up' : 'text-down'}`}>{fmtPrice(l[0])}</span>
      <span className="relative text-right">{l[1].toFixed(4)}</span>
      <span className="relative text-right text-muted">{fmtMoney(l[0] * l[1], 1)}</span>
    </div>
  );
  return (
    <div className="p-2 space-y-2">
      <div className="flex items-center gap-2 text-[11px]">
        <span className="num text-accent text-[13px]">{binance.pair(sym)}</span>
        {status === 'demo' ? <Badge tone="demo">DEMO — Binance unreachable, synthetic book</Badge> : status === 'live' ? <Badge tone="ok">● LIVE WebSocket</Badge> : <Badge tone="warn">{status}</Badge>}
        <span className="text-muted ml-auto">Source: Binance public market data</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 border border-line rounded p-2">
        <Stat label="Mid price" value={fmtPrice(m.mid)} valueClass="text-accent" />
        <Stat label="Spread" info="bid-ask" value={fmtPrice(m.spread)} sub={`${m.spreadBps.toFixed(2)} bps`} />
        <Stat label="Bids within 0.1%" info="depth-chart" value={fmtMoney(m.w.b)} valueClass="text-up" />
        <Stat label="Asks within 0.1%" info="depth-chart" value={fmtMoney(m.w.a)} valueClass="text-down" />
        <Stat label="Book imbalance" info="order-book" value={fmtPct(m.w.imb, 0, true)} valueClass={m.w.imb > 0 ? 'text-up' : 'text-down'} />
      </div>
      <Summary lines={[
        `The best buyer pays ${fmtPrice(m.bb)} and the best seller asks ${fmtPrice(m.ba)} — a spread of ${m.spreadBps.toFixed(2)} basis points, which is ${m.spreadBps < 2 ? 'very tight: this market is highly liquid' : m.spreadBps < 10 ? 'reasonably tight' : 'wide: expect to lose some value crossing it'}.`,
        `Near the price there is ${fmtMoney(m.w.b)} of buy orders vs ${fmtMoney(m.w.a)} of sell orders (${m.w.imb > 0.15 ? 'more buying interest' : m.w.imb < -0.15 ? 'more selling interest' : 'roughly balanced'}). Order books change in milliseconds and orders can be pulled, so treat this as a snapshot, not a forecast.`,
        trades.length ? `Recent trades: ${fmtMoney(flow.buy)} bought aggressively vs ${fmtMoney(flow.sell)} sold.` : '',
      ]} />
      <ChartBox title="Depth chart (cumulative size)" info="depth-chart" height={180} name={`depth-${sym}`}>
        <ResponsiveContainer>
          <AreaChart data={m.chart}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis dataKey="p" type="number" domain={['dataMin', 'dataMax']} {...RC.axis} tickFormatter={(v) => fmtPrice(v)} />
            <YAxis {...RC.axis} width={44} />
            <Tooltip {...RC.tooltip} labelFormatter={(v) => fmtPrice(v as number)} formatter={(v: number) => v.toFixed(4)} />
            <ReferenceLine x={m.mid} stroke="#7d8a99" strokeDasharray="3 3" />
            <Area type="stepAfter" dataKey="bid" stroke="#22c55e" fill="rgba(34,197,94,0.2)" isAnimationActive={false} connectNulls={false} />
            <Area type="stepBefore" dataKey="ask" stroke="#94a3b8" fill="rgba(148,163,184,0.2)" isAnimationActive={false} connectNulls={false} />
          </AreaChart>
        </ResponsiveContainer>
      </ChartBox>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="border border-line rounded">
          <div className="text-[10px] text-muted px-1 py-0.5 border-b border-line flex justify-between"><span>Asks (sellers) <Info id="order-book" /></span><span>size · value</span></div>
          {m.asks.slice(0, 15).reverse().map((l) => <Row key={l[0]} l={l} side="a" />)}
          <div className="text-center num text-accent text-[12px] border-y border-line py-0.5">{fmtPrice(m.mid)} <span className="text-muted text-[10px]">spread {fmtPrice(m.spread)}</span></div>
          {m.bids.slice(0, 15).map((l) => <Row key={l[0]} l={l} side="b" />)}
        </div>
        <div className="border border-line rounded md:col-span-2">
          <div className="text-[10px] text-muted px-1 py-0.5 border-b border-line">Trade tape — green = buyer crossed the spread, red = seller did <Info id="trade-tape" /></div>
          <div className="max-h-[540px] overflow-auto">
            {trades.length === 0 && <div className="text-muted text-[11px] p-2">{status === 'demo' ? 'No trade feed in DEMO mode.' : 'Waiting for trades…'}</div>}
            {trades.map((t) => (
              <div key={t.id} className="grid grid-cols-4 text-[11px] num px-1 leading-[17px]">
                <span className="text-muted">{new Date(t.t).toLocaleTimeString()}</span>
                <span className={t.sell ? 'text-down' : 'text-up'}>{fmtPrice(t.p)}</span>
                <span className="text-right">{t.q.toFixed(5)}</span>
                <span className="text-right text-muted">{fmtMoney(t.p * t.q, 1)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <LearnNote title="Reading an order book">Bids are standing offers to buy; asks are offers to sell. When someone wants to trade immediately they "cross the spread" and take the best opposite order — that's a trade on the tape. A thick wall of orders can slow price moves, but walls are often cancelled before they're hit.</LearnNote>
    </div>
  );
}
