/**
 * Polygon.io (now also branded "Massive") — free key, 5 calls/min, CORS allowed.
 * Free tier: end-of-day aggregates (2 years), previous close, ticker details, news.
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey } from '../../../store/settings';
import { isoDate, daysAgo } from '../util';
import type { Quote, Candle, Profile, NewsItem } from '../types';

const BASE = 'https://api.polygon.io';
const P = 'polygon';

function check(b: unknown) {
  const o = b as { status?: string; error?: string; message?: string };
  if (o?.status === 'ERROR' || o?.status === 'NOT_AUTHORIZED') {
    const m = o.error ?? o.message ?? 'Error';
    if (/exceeded|limit/i.test(m)) throw new DataError('rate-limited', P, m);
    if (/not entitled|upgrade|plan/i.test(m)) throw new DataError('premium', P, m);
    throw new DataError('bad-key', P, m);
  }
}

async function get<T>(path: string, ttl: number): Promise<T> {
  const k = getKey('polygon');
  if (!k) throw new DataError('no-key', P, 'Polygon key missing.');
  return (await fetchData<T>(`${BASE}${path}${path.includes('?') ? '&' : '?'}apiKey=${k}`, { provider: P, ttl, check })).body;
}

export async function quote(symbol: string): Promise<Quote> {
  const r = await get<{ results: { c: number; o: number; h: number; l: number; v: number; t: number }[] }>(`/v2/aggs/ticker/${encodeURIComponent(symbol)}/prev`, 30 * 60_000);
  const q = r.results?.[0];
  if (!q) throw new DataError('not-found', P, `No data for ${symbol}`);
  return { symbol, price: q.c, change: q.c - q.o, changePct: q.c / q.o - 1, open: q.o, high: q.h, low: q.l, volume: q.v, time: q.t };
}

export async function candles(symbol: string, days: number): Promise<Candle[]> {
  const r = await get<{ results: { t: number; o: number; h: number; l: number; c: number; v: number }[] }>(
    `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${isoDate(daysAgo(Math.min(days, 730)))}/${isoDate(new Date())}?adjusted=true&sort=asc&limit=50000`, 6 * 3_600_000);
  if (!r.results?.length) throw new DataError('not-found', P, `No history for ${symbol}`);
  return r.results.map((x) => ({ time: Math.floor(x.t / 1000), open: x.o, high: x.h, low: x.l, close: x.c, volume: x.v }));
}

export async function profile(symbol: string): Promise<Profile> {
  const r = await get<{ results: Record<string, unknown> }>(`/v3/reference/tickers/${encodeURIComponent(symbol)}`, 7 * 86_400_000);
  const x = r.results;
  if (!x) throw new DataError('not-found', P, `No profile for ${symbol}`);
  return { symbol, name: String(x.name ?? symbol), description: String(x.description ?? ''), exchange: String(x.primary_exchange ?? ''), industry: String(x.sic_description ?? ''),
    marketCap: Number(x.market_cap) || undefined, website: String(x.homepage_url ?? ''), employees: Number(x.total_employees) || undefined, ipoDate: String(x.list_date ?? ''),
    sharesOutstanding: Number(x.share_class_shares_outstanding) || undefined, currency: String(x.currency_name ?? 'usd').toUpperCase() };
}

export async function news(symbol: string): Promise<NewsItem[]> {
  const r = await get<{ results: { id: string; title: string; description: string; published_utc: string; article_url: string; publisher: { name: string }; image_url: string; tickers: string[] }[] }>(
    `/v2/reference/news?ticker=${encodeURIComponent(symbol)}&limit=30&order=desc`, 15 * 60_000);
  return (r.results ?? []).map((n) => ({ id: `pg-${n.id}`, headline: n.title, summary: n.description, source: n.publisher?.name ?? 'Polygon', url: n.article_url, datetime: Date.parse(n.published_utc), image: n.image_url, tickers: n.tickers }));
}
