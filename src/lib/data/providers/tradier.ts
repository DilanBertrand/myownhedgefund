/**
 * Tradier — option chains with Greeks. Needs a (free sandbox/developer) token.
 * Browser access may be blocked by CORS depending on Tradier's policy; if so,
 * enable "use proxy for Tradier" in Settings or import a chain as CSV/JSON.
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey, useSettings } from '../../../store/settings';
import type { OptionQuote } from '../types';

const BASE = 'https://sandbox.tradier.com/v1';

async function get<T>(path: string, ttl: number): Promise<T> {
  const k = getKey('tradier');
  if (!k) throw new DataError('no-key', 'tradier', 'Tradier token missing.');
  const s = useSettings.getState();
  return (await fetchData<T>(`${BASE}${path}`, { provider: 'tradier', ttl, headers: { Authorization: `Bearer ${k}`, Accept: 'application/json' }, viaProxy: s.proxyFor.tradier && !!s.corsProxy, cacheKey: `tradier:${path}` })).body;
}

export async function expirations(symbol: string): Promise<string[]> {
  const r = await get<{ expirations: { date: string[] | string } | null }>(`/markets/options/expirations?symbol=${symbol}`, 3_600_000);
  const d = r.expirations?.date;
  if (!d) throw new DataError('not-found', 'tradier', `No options for ${symbol}`);
  return Array.isArray(d) ? d : [d];
}

export async function chain(symbol: string, expiration: string): Promise<OptionQuote[]> {
  const r = await get<{ options: { option: { option_type: 'call' | 'put'; strike: number; expiration_date: string; bid: number; ask: number; last: number; volume: number; open_interest: number; greeks?: { mid_iv?: number } }[] } | null }>(
    `/markets/options/chains?symbol=${symbol}&expiration=${expiration}&greeks=true`, 5 * 60_000);
  return (r.options?.option ?? []).map((o) => ({ type: o.option_type, strike: o.strike, expiry: o.expiration_date, bid: o.bid, ask: o.ask, last: o.last, volume: o.volume, openInterest: o.open_interest, iv: o.greeks?.mid_iv }));
}
