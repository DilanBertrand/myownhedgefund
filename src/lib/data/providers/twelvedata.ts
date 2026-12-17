/**
 * Twelve Data (twelvedata.com) — free key, 800 calls/day & 8/min, CORS allowed.
 * Best free source of price HISTORY from the browser, incl. intraday bars,
 * for US stocks/ETFs, forex and crypto.
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey } from '../../../store/settings';
import { num } from '../util';
import type { Quote, Candle, Interval, SearchResult } from '../types';

const BASE = 'https://api.twelvedata.com';
const P = 'twelvedata';

function check(b: unknown) {
  const o = b as { status?: string; code?: number; message?: string };
  if (o && o.status === 'error') {
    if (o.code === 429) throw new DataError(/day|daily/i.test(o.message ?? '') ? 'quota' : 'rate-limited', P, o.message ?? 'Rate limited');
    if (o.code === 401) throw new DataError('bad-key', P, o.message ?? 'Bad key');
    if (o.code === 403) throw new DataError('premium', P, o.message ?? 'Needs a paid plan');
    if (o.code === 404 || o.code === 400) throw new DataError('not-found', P, o.message ?? 'Not found');
    throw new DataError('network', P, o.message ?? 'Error');
  }
}

async function get<T>(path: string, ttl: number): Promise<T> {
  const k = getKey('twelvedata');
  if (!k) throw new DataError('no-key', P, 'Twelve Data key missing.');
  return (await fetchData<T>(`${BASE}${path}&apikey=${k}`, { provider: P, ttl, check })).body;
}

export async function quote(symbol: string): Promise<Quote> {
  const q = await get<Record<string, string>>(`/quote?symbol=${encodeURIComponent(symbol)}`, 60_000);
  return { symbol, name: q.name, price: num(q.close) ?? NaN, change: num(q.change) ?? 0, changePct: (num(q.percent_change) ?? 0) / 100,
    open: num(q.open), high: num(q.high), low: num(q.low), prevClose: num(q.previous_close), volume: num(q.volume), time: (num(q.timestamp) ?? 0) * 1000 };
}

export async function candles(symbol: string, interval: Interval, outputsize: number): Promise<Candle[]> {
  const r = await get<{ values: Record<string, string>[] }>(`/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=${Math.min(outputsize, 5000)}`,
    interval === '1day' || interval === '1week' ? 3 * 3_600_000 : 60_000);
  if (!r.values?.length) throw new DataError('not-found', P, `No history for ${symbol}`);
  return r.values.map((v) => ({ time: Math.floor(Date.parse(v.datetime.includes(' ') ? v.datetime.replace(' ', 'T') + 'Z' : v.datetime) / 1000), open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: num(v.volume) ?? 0 }))
    .sort((a, b) => a.time - b.time);
}

export async function search(q: string): Promise<SearchResult[]> {
  // symbol_search works without a key, but we still go through fetchData for caching.
  const r = (await fetchData<{ data: { symbol: string; instrument_name: string; exchange: string; country: string; instrument_type: string }[] }>(
    `${BASE}/symbol_search?symbol=${encodeURIComponent(q)}&outputsize=12`, { provider: P, ttl: 86_400_000 })).body;
  return (r.data ?? []).filter((x) => x.country === 'United States' || x.instrument_type === 'Digital Currency')
    .map((x) => ({ symbol: x.symbol, name: x.instrument_name, kind: x.instrument_type === 'Digital Currency' ? 'crypto' : 'equity', exchange: x.exchange }));
}
