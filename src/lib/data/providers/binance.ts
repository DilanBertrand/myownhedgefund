/**
 * Binance public market data — no key, CORS allowed. REST + WebSocket.
 * NOTE: binance.com blocks some regions (e.g. the US returns HTTP 451). We
 * automatically fall back to Binance's public market-data mirror
 * (data-api.binance.vision / data-stream.binance.vision).
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import type { Candle, Quote } from '../types';

const REST = ['https://api.binance.com', 'https://data-api.binance.vision'];
const WS = ['wss://stream.binance.com:9443', 'wss://data-stream.binance.vision'];
const P = 'binance';
let restIdx = 0;

async function get<T>(path: string, ttl: number): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < REST.length; i++) {
    const idx = (restIdx + i) % REST.length;
    try {
      const r = (await fetchData<T>(`${REST[idx]}${path}`, { provider: P, ttl, cacheKey: `binance:${path}`, retries: 1 })).body;
      restIdx = idx;
      return r;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

/** Map our symbol ("BTC") to a Binance pair ("BTCUSDT"). */
export const pair = (sym: string) => (sym.toUpperCase().endsWith('USDT') ? sym.toUpperCase() : `${sym.toUpperCase()}USDT`);

export async function ticker24(symbols: string[]): Promise<Quote[]> {
  const pairs = JSON.stringify(symbols.map(pair));
  const r = await get<{ symbol: string; lastPrice: string; priceChange: string; priceChangePercent: string; highPrice: string; lowPrice: string; openPrice: string; quoteVolume: string; volume: string; closeTime: number }[]>(
    `/api/v3/ticker/24hr?symbols=${encodeURIComponent(pairs)}`, 10_000);
  return r.map((t) => ({ symbol: t.symbol.replace(/USDT$/, ''), price: +t.lastPrice, change: +t.priceChange, changePct: +t.priceChangePercent / 100,
    high: +t.highPrice, low: +t.lowPrice, open: +t.openPrice, volume: +t.quoteVolume, time: t.closeTime }));
}

export type KlineInterval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';

export async function klines(sym: string, interval: KlineInterval, limit = 1000): Promise<Candle[]> {
  const r = await get<(string | number)[][]>(`/api/v3/klines?symbol=${pair(sym)}&interval=${interval}&limit=${limit}`, interval === '1d' || interval === '1w' ? 30 * 60_000 : 30_000);
  if (!r?.length) throw new DataError('not-found', P, `No klines for ${sym}`);
  return r.map((k) => ({ time: Math.floor(Number(k[0]) / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
}

export async function depth(sym: string, limit = 100) {
  return get<{ bids: [string, string][]; asks: [string, string][] }>(`/api/v3/depth?symbol=${pair(sym)}&limit=${limit}`, 0);
}

export async function trades(sym: string, limit = 50) {
  return get<{ id: number; price: string; qty: string; time: number; isBuyerMaker: boolean }[]>(`/api/v3/trades?symbol=${pair(sym)}&limit=${limit}`, 0);
}

/** Perpetual futures funding rates (fapi). Blocked in some regions. */
export async function premiumIndex() {
  const r = (await fetchData<{ symbol: string; markPrice: string; indexPrice: string; lastFundingRate: string; nextFundingTime: number; interestRate: string }[]>(
    'https://fapi.binance.com/fapi/v1/premiumIndex', { provider: P, ttl: 60_000, retries: 1 })).body;
  return r;
}

export async function fundingHistory(sym: string, limit = 200) {
  return (await fetchData<{ symbol: string; fundingTime: number; fundingRate: string; markPrice: string }[]>(
    `https://fapi.binance.com/fapi/v1/fundingRate?symbol=${pair(sym)}&limit=${limit}`, { provider: P, ttl: 10 * 60_000, retries: 1 })).body;
}

export async function openInterest(sym: string) {
  return (await fetchData<{ openInterest: string; symbol: string; time: number }>(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${pair(sym)}`, { provider: P, ttl: 60_000, retries: 1 })).body;
}

/**
 * Open a combined-stream WebSocket. Falls back to the mirror if the main host fails.
 * Returns a close() function. `onStatus` reports 'live' | 'reconnecting' | 'down'.
 */
export function stream(streams: string[], onMsg: (stream: string, data: unknown) => void, onStatus?: (s: 'live' | 'reconnecting' | 'down') => void): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let hostIdx = 0;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const connect = () => {
    if (closed) return;
    try {
      ws = new WebSocket(`${WS[hostIdx]}/stream?streams=${streams.join('/')}`);
    } catch {
      onStatus?.('down');
      return;
    }
    ws.onopen = () => { failures = 0; onStatus?.('live'); };
    ws.onmessage = (ev) => {
      try { const m = JSON.parse(ev.data); onMsg(m.stream, m.data); } catch { /* ignore */ }
    };
    ws.onclose = () => {
      if (closed) return;
      failures++;
      if (failures % 2 === 0) hostIdx = (hostIdx + 1) % WS.length; // switch host after repeated failures
      onStatus?.(failures > 6 ? 'down' : 'reconnecting');
      // exponential backoff, capped at 30s
      timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** Math.min(failures, 5)));
    };
    ws.onerror = () => { try { ws?.close(); } catch { /* ignore */ } };
  };
  connect();
  return () => { closed = true; clearTimeout(timer); try { ws?.close(); } catch { /* ignore */ } };
}
