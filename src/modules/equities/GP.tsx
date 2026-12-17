/**
 * GP — Graph Price. Candles + technical indicators. Crypto updates live via WebSocket.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { UTCTimestamp, ISeriesApi, SeriesType } from 'lightweight-charts';
import { usePanel, useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { getCandles, binance } from '../../lib/data/market';
import type { Candle, Range, Interval } from '../../lib/data/types';
import { sma, ema, rsi, macd, bollinger, vwap } from '../../lib/quant/indicators';
import { annualizedVol } from '../../lib/quant/risk';
import { simpleReturns } from '../../lib/quant/stats';
import { PriceChart, type Overlay, type PaneDef } from '../../components/PriceChart';
import { Async, SourceBadge, ChartSkeleton } from '../../components/data';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Tabs, Badge } from '../../components/ui';
import { fmtPct, fmtPrice, signClass } from '../../lib/format';
import { downloadPng, stamp } from '../../lib/export';

const RANGES: Range[] = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '2Y', '5Y', 'MAX'];
const INDICATORS = [
  { id: 'sma20', label: 'SMA20', info: 'sma' }, { id: 'sma50', label: 'SMA50', info: 'sma' }, { id: 'sma200', label: 'SMA200', info: 'sma' },
  { id: 'ema20', label: 'EMA20', info: 'ema' }, { id: 'bb', label: 'Bollinger', info: 'bollinger' }, { id: 'vwap', label: 'VWAP', info: 'vwap' },
  { id: 'vol', label: 'Volume', info: 'volume' }, { id: 'rsi', label: 'RSI', info: 'rsi' }, { id: 'macd', label: 'MACD', info: 'macd' },
] as const;

function intervalFor(range: Range, kind: string): Interval {
  if (range === '1D') return '5min';
  if (range === '5D') return kind === 'crypto' ? '1h' : '15min';
  if (range === '5Y' || range === 'MAX') return kind === 'crypto' ? '1week' : '1day';
  return '1day';
}

export default function GP() {
  const { security } = usePanel();
  const [range, setRange] = useParam<Range>('range', '1Y');
  const [type, setType] = useParam<'candle' | 'line' | 'area'>('type', 'candle');
  const [ind, setInd] = useParam<string[]>('ind', ['sma50', 'sma200', 'vol', 'rsi']);
  const sec = security ?? { symbol: 'AAPL', kind: 'equity' as const };
  const interval = sec.kind === 'equity' ? intervalFor(range, 'equity') : sec.kind === 'crypto' ? intervalFor(range, 'crypto') : '1day';
  const effRange: Range = sec.kind === 'fx' || sec.kind === 'rate' ? (range === '1D' || range === '5D' ? '1M' : range) : range;
  const state = useData(`candles:${sec.kind}:${sec.symbol}:${effRange}:${interval}`, () => getCandles(sec, effRange, interval), { maxAgeMs: interval === '1day' ? 10 * 60_000 : 60_000 });
  const boxRef = useRef<HTMLDivElement>(null);

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-1.5 px-1.5 py-1 border-b border-line flex-wrap" data-no-export="true">
        <Tabs value={effRange} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: r }))} />
        <Tabs value={type} onChange={setType} options={[{ value: 'candle', label: 'Candles' }, { value: 'line', label: 'Line' }, { value: 'area', label: 'Area' }]} />
        <div className="flex items-center gap-1 flex-wrap">
          {INDICATORS.map((i) => (
            <span key={i.id} className="inline-flex items-center gap-0.5">
              <button onClick={() => setInd(ind.includes(i.id) ? ind.filter((x) => x !== i.id) : [...ind, i.id])}
                className={`px-1.5 rounded text-[10px] border ${ind.includes(i.id) ? 'border-accent/60 text-accent bg-accent/10' : 'border-line text-muted hover:text-white'}`}>{i.label}</button>
              <Info id={i.info} />
            </span>
          ))}
        </div>
        <button className="ml-auto text-[10px] text-muted hover:text-accent" onClick={() => downloadPng(`GP-${sec.symbol}-${stamp()}`, boxRef.current)}>⭳ PNG</button>
      </div>
      <div ref={boxRef} className="flex-1 min-h-0 flex flex-col">
        <Async state={state} what={`price history for ${sec.symbol}`} skeleton={<div className="flex-1 p-2"><ChartSkeleton /></div>}>
          {(d) => <ChartBody candles={d.data} meta={d.meta} ind={ind} type={type} symbol={sec.symbol} kind={sec.kind} interval={interval} range={effRange} />}
        </Async>
      </div>
    </div>
  );
}

function ChartBody({ candles: initial, meta, ind, type, symbol, kind, interval, range }: { candles: Candle[]; meta: import('../../lib/data/types').Meta; ind: string[]; type: 'candle' | 'line' | 'area'; symbol: string; kind: string; interval: Interval; range: Range }) {
  const candles = initial;
  const [live, setLive] = useState<{ price: number; status: string } | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);

  // Live kline updates for crypto via Binance WebSocket.
  useEffect(() => {
    if (kind !== 'crypto' || meta.demo || !meta.source.includes('Binance')) return;
    const bi: Record<string, string> = { '1min': '1m', '5min': '5m', '15min': '15m', '1h': '1h', '1day': '1d', '1week': '1w' };
    const close = binance.stream([`${binance.pair(symbol).toLowerCase()}@kline_${bi[interval]}`], (_s, d) => {
      const k = (d as { k: { t: number; o: string; h: string; l: string; c: string } }).k;
      const bar = { time: Math.floor(k.t / 1000) as UTCTimestamp, open: +k.o, high: +k.h, low: +k.l, close: +k.c };
      try {
        if (type === 'candle') mainRef.current?.update(bar);
        else mainRef.current?.update({ time: bar.time, value: bar.close });
      } catch { /* out-of-order bars are ignored */ }
      setLive((l) => ({ price: +k.c, status: l?.status ?? 'live' }));
    }, (st) => setLive((l) => ({ price: l?.price ?? NaN, status: st })));
    return close;
  }, [kind, symbol, interval, meta, type]);

  const closes = useMemo(() => candles.map((c) => c.close), [candles]);
  const overlays = useMemo<Overlay[]>(() => {
    const o: Overlay[] = [];
    if (ind.includes('sma20')) o.push({ id: 'sma20', values: sma(closes, 20), color: '#60a5fa', title: 'SMA20' });
    if (ind.includes('sma50')) o.push({ id: 'sma50', values: sma(closes, 50), color: '#7cc4ff', title: 'SMA50' });
    if (ind.includes('sma200')) o.push({ id: 'sma200', values: sma(closes, 200), color: '#c9d4e3', title: 'SMA200', width: 2 });
    if (ind.includes('ema20')) o.push({ id: 'ema20', values: ema(closes, 20), color: '#e8eef7', title: 'EMA20' });
    if (ind.includes('bb')) {
      const b = bollinger(closes);
      o.push({ id: 'bbu', values: b.upper, color: '#94a3b8', dashed: true }, { id: 'bbm', values: b.mid, color: '#64748b', dashed: true }, { id: 'bbl', values: b.lower, color: '#94a3b8', dashed: true });
    }
    if (ind.includes('vwap') && candles.some((c) => c.volume > 0)) o.push({ id: 'vwap', values: vwap(candles.map((c) => c.high), candles.map((c) => c.low), closes, candles.map((c) => c.volume)), color: '#9aa7b8', title: 'VWAP' });
    return o;
  }, [ind, closes, candles]);
  const panes = useMemo<PaneDef[]>(() => {
    const p: PaneDef[] = [];
    if (ind.includes('rsi')) p.push({ id: 'rsi', height: 80, lines: [{ id: 'rsi', values: rsi(closes), color: '#a78bfa', title: 'RSI' }], levels: [{ value: 70, color: '#94a3b8' }, { value: 30, color: '#4da3ff' }] });
    if (ind.includes('macd')) {
      const m = macd(closes);
      p.push({ id: 'macd', height: 90, lines: [{ id: 'macd', values: m.macd, color: '#7cc4ff', title: 'MACD' }, { id: 'sig', values: m.signal, color: '#9aa7b8', title: 'Signal' }], histogram: { values: m.histogram, color: (v) => (v >= 0 ? 'rgba(77,163,255,.5)' : 'rgba(148,163,184,.5)') } });
    }
    return p;
  }, [ind, closes]);

  const last = closes[closes.length - 1], first = closes[0];
  const chg = last / first - 1;
  const hi = Math.max(...candles.map((c) => c.high)), lo = Math.min(...candles.map((c) => c.low));
  const isRate = kind === 'rate';
  const ppy = kind === 'crypto' ? 365 : 252;
  const vol = interval === '1day' && !isRate ? annualizedVol(simpleReturns(closes), ppy) : NaN;
  const s200 = sma(closes, 200)[closes.length - 1], s50 = sma(closes, 50)[closes.length - 1];
  const r = rsi(closes)[closes.length - 1];
  const summary: string[] = [];
  summary.push(`${symbol} ${isRate ? 'yield' : ''} ${chg >= 0 ? 'rose' : 'fell'} ${fmtPct(Math.abs(isRate ? (last - first) / 100 : chg), 1)}${isRate ? ' points' : ''} over this ${range} window, trading between ${fmtPrice(lo)} and ${fmtPrice(hi)}.`);
  if (Number.isFinite(s200)) summary.push(`It is ${last > s200 ? 'ABOVE' : 'BELOW'} its 200-period average (${fmtPrice(s200)}), which traders read as a long-term ${last > s200 ? 'uptrend' : 'downtrend'}.`);
  else if (Number.isFinite(s50)) summary.push(`It is ${last > s50 ? 'above' : 'below'} its 50-period average — a ${last > s50 ? 'positive' : 'negative'} medium-term trend.`);
  if (Number.isFinite(r)) summary.push(`RSI is ${r.toFixed(0)}: ${r > 70 ? 'overbought — it has risen fast and may cool off' : r < 30 ? 'oversold — it has fallen fast and may bounce' : 'neutral momentum'}.`);
  if (Number.isFinite(vol)) summary.push(`Annualised volatility is ${fmtPct(vol, 0)} — ${vol > 0.6 ? 'very high (crypto-like swings)' : vol > 0.35 ? 'high' : vol > 0.18 ? 'typical for a single stock' : 'fairly calm'}.`);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-3 px-2 py-1 flex-wrap">
        <span className="num text-[16px] text-white">{isRate ? `${last.toFixed(3)}%` : fmtPrice(live?.price && Number.isFinite(live.price) ? live.price : last)}</span>
        <span className={`num text-[12px] ${signClass(chg)}`}>{isRate ? `${((last - first) * 100).toFixed(0)}bp` : fmtPct(chg, 2, true)} <span className="text-muted text-[10px]">{range}</span></span>
        {live && <Badge tone={live.status === 'live' ? 'ok' : 'warn'}>{live.status === 'live' ? '● LIVE' : live.status}</Badge>}
        <span className="text-[10px] text-muted">H {fmtPrice(hi)} · L {fmtPrice(lo)}</span>
        {Number.isFinite(vol) && <span className="text-[10px] text-muted inline-flex items-center gap-1">Vol {fmtPct(vol, 0)} <Info id="volatility" /></span>}
        <span className="ml-auto"><SourceBadge meta={meta} /></span>
      </div>
      <div className="px-2 pb-1"><Summary lines={summary} /></div>
      <div className="flex-1 min-h-[180px]">
        <PriceChart candles={candles} type={type} overlays={overlays} panes={panes} showVolume={ind.includes('vol')} priceDigits={isRate ? 3 : undefined}
          onReady={({ main }) => { mainRef.current = main; }} />
      </div>
      <div className="px-2 py-1 space-y-1">
        {ind.includes('rsi') && <LearnNote title="RSI pane">Purple line from 0 to 100. Above the red dotted line (70) = overbought; below the green one (30) = oversold.</LearnNote>}
        {ind.includes('macd') && <LearnNote title="MACD pane">Blue = MACD, orange = signal. Blue crossing above orange = momentum turning up. Bars show the gap between them.</LearnNote>}
        {(ind.includes('sma50') || ind.includes('sma200')) && <LearnNote title="Moving averages">Cyan = 50-day, pink = 200-day average. When the 50 crosses above the 200 it's called a "golden cross" (bullish); below is a "death cross".</LearnNote>}
        {ind.includes('bb') && <LearnNote title="Bollinger Bands">Grey dashed bands = 20-day average ± 2 standard deviations. About 95% of closes fall inside if returns were bell-shaped.</LearnNote>}
      </div>
    </div>
  );
}
