/**
 * Frankfurter (frankfurter.dev) — free, no key, CORS allowed.
 * Daily foreign-exchange reference rates published by the European Central Bank
 * (~16:00 CET on working days), going back to 1999. Not intraday.
 */
import { fetchData } from '../http';
import type { SeriesPoint } from '../types';

const HOSTS = ['https://api.frankfurter.dev/v1', 'https://api.frankfurter.app'];
const P = 'frankfurter';

async function get<T>(path: string, ttl: number): Promise<T> {
  let last: unknown;
  for (const h of HOSTS) {
    try { return (await fetchData<T>(`${h}${path}`, { provider: P, ttl, cacheKey: `fx:${path}`, retries: 1 })).body; } catch (e) { last = e; }
  }
  throw last;
}

/** Latest rates: units of each currency per 1 `base`. */
export async function latest(base = 'USD') {
  return get<{ base: string; date: string; rates: Record<string, number> }>(`/latest?base=${base}`, 60 * 60_000);
}

/** Rates on a specific past date (for daily change). */
export async function onDate(date: string, base = 'USD') {
  return get<{ base: string; date: string; rates: Record<string, number> }>(`/${date}?base=${base}`, 7 * 86_400_000);
}

export async function timeSeries(base: string, quote: string, from: string): Promise<SeriesPoint[]> {
  const r = await get<{ rates: Record<string, Record<string, number>> }>(`/${from}..?base=${base}&symbols=${quote}`, 6 * 60 * 60_000);
  return Object.entries(r.rates).map(([date, v]) => ({ date, value: v[quote] })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export async function currencies() {
  return get<Record<string, string>>('/currencies', 30 * 86_400_000);
}
