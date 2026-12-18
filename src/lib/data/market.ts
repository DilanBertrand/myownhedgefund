/**
 * The ROUTER. Screens never call a provider directly; they ask for "a quote"
 * or "financial statements" and this module tries each configured provider in
 * order until one answers. This is the "adapter" layer: to plug in a paid feed
 * later, write one provider file and add it to the relevant chain below.
 */
import { DataError, type DataErrorKind } from './errors';
import type { Meta, Security, Quote, Candle, Profile, Metrics, Financials, NewsItem, EarningsRecord, Recommendation, InsiderTx, SearchResult, YieldCurve, SeriesPoint, Sourced, Range, Interval, StatementPeriod } from './types';
import { useSettings, hasKey, type ProviderId } from '../../store/settings';
import { rangeToDays, isoDate, daysAgo } from './util';
import { UNIVERSE, RATE_SYMBOLS, guessKind } from './universe';
import * as finnhub from './providers/finnhub';
import * as fmp from './providers/fmp';
import * as av from './providers/alphavantage';
import * as td from './providers/twelvedata';
import * as polygon from './providers/polygon';
import * as cg from './providers/coingecko';
import * as binance from './providers/binance';
import * as fx from './providers/frankfurter';
import * as treasury from './providers/treasury';
import * as fred from './providers/fred';
import * as demo from './providers/demo';
import * as snap from './providers/snapshot';
import { cacheGet, cacheSet } from './cache';

export const PROVIDER_NAMES: Record<string, string> = {
  finnhub: 'Finnhub', fmp: 'Financial Modeling Prep', alphavantage: 'Alpha Vantage', twelvedata: 'Twelve Data', polygon: 'Polygon',
  coingecko: 'CoinGecko', binance: 'Binance', frankfurter: 'ECB via Frankfurter', treasury: 'US Treasury', fred: 'FRED', mempool: 'mempool.space',
  demo: 'DEMO (synthetic)', snapshot: 'Saved end-of-day data', saved: 'Saved on this device', fiscaldata: 'US Treasury Fiscal Data', tradier: 'Tradier',
};

const DELAY: Record<string, string> = {
  finnhub: 'Real-time (US, IEX-based on free tier)', twelvedata: 'Delayed / EOD on free tier', fmp: 'Delayed / EOD on free tier', alphavantage: 'End of day',
  polygon: 'Previous close (free tier)', binance: 'Live', coingecko: '~1 min', frankfurter: 'Daily ECB fix (~16:00 CET)', treasury: 'Daily close', fred: 'Official release',
};

type Attempt<T> = { provider: string; key?: ProviderId; run: () => Promise<T> | T };

/** Error raised when every provider failed. `kind` is the most useful reason. */
export class ChainError extends DataError {
  constructor(kind: DataErrorKind, message: string, public attempts: { provider: string; error: string }[]) {
    super(kind, 'all', message);
  }
}

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

interface ChainOpts<T> {
  /** remember the last good live answer under this key (for offline use) */
  save?: string;
  /** extra saved keys to try when the main one is missing (e.g. a longer chart range) */
  read?: string[];
  /** reshape a saved/snapshot answer before use (e.g. trim a chart to the range asked) */
  adapt?: (t: T) => T;
  /** real end-of-day data from the snapshot shipped with the site */
  snapshot?: () => Promise<{ data: T; asOf: number } | undefined>;
}
interface Saved<T> { data: T; meta: Meta }

/**
 * Try each provider in turn. When none answers (no key, no internet, outage):
 *   1. the newest of: the last good answer saved on this device, or the daily snapshot
 *   2. DEMO numbers (clearly labelled) as the last resort
 */
async function chain<T>(what: string, attempts: Attempt<T>[], demoFn?: () => T, validate?: (t: T) => boolean, opts: ChainOpts<T> = {}): Promise<Sourced<T>> {
  const tried: { provider: string; error: string; kind: DataErrorKind }[] = [];
  const offline = isOffline();
  for (const a of attempts) {
    if (a.key && !hasKey(a.key)) { tried.push({ provider: a.provider, error: 'no API key', kind: 'no-key' }); continue; }
    if (offline) { tried.push({ provider: a.provider, error: 'no internet connection', kind: 'network' }); continue; }
    try {
      const data = await a.run();
      if (validate && !validate(data)) throw new DataError('not-found', a.provider, 'empty response');
      const out = { data, meta: { source: PROVIDER_NAMES[a.provider] ?? a.provider, asOf: Date.now(), delay: DELAY[a.provider], attempts: tried.map(({ provider, error }) => ({ provider, error })) } };
      if (opts.save) void cacheSet<Saved<T>>(`good:${opts.save}`, { data, meta: { ...out.meta, attempts: undefined } }, a.provider);
      return out;
    } catch (e) {
      const de = e instanceof DataError ? e : new DataError('network', a.provider, String(e));
      tried.push({ provider: a.provider, error: `${de.kind}: ${de.message}`, kind: de.kind });
    }
  }
  const attemptsOut = tried.map(({ provider, error }) => ({ provider, error }));
  const adapt = opts.adapt ?? ((t: T) => t);
  let saved: Saved<T> | undefined;
  for (const k of opts.save ? [opts.save, ...(opts.read ?? [])] : []) {
    const e = await cacheGet<Saved<T>>(`good:${k}`);
    if (e?.v && (!validate || validate(adapt(e.v.data)))) { saved = e.v; break; }
  }
  const sn = opts.snapshot ? await opts.snapshot().catch(() => undefined) : undefined;
  const snapOk = sn && (!validate || validate(adapt(sn.data))) ? sn : undefined;
  if (saved && (!snapOk || saved.meta.asOf >= snapOk.asOf)) {
    return { data: adapt(saved.data), meta: { ...saved.meta, stale: true, cached: true, attempts: attemptsOut } };
  }
  if (snapOk) {
    const d = new Date(snapOk.asOf).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return { data: adapt(snapOk.data), meta: { source: PROVIDER_NAMES.snapshot, asOf: snapOk.asOf, snapshot: true, delay: `End of day (as of ${d})`, attempts: attemptsOut } };
  }
  if (demoFn && useSettings.getState().demoFallback) {
    return { data: demoFn(), meta: { source: PROVIDER_NAMES.demo, asOf: Date.now(), demo: true, attempts: attemptsOut } };
  }
  const priority: DataErrorKind[] = ['rate-limited', 'quota', 'premium', 'bad-key', 'cors', 'not-found', 'no-key', 'network', 'parse', 'unsupported'];
  const kinds = tried.map((t) => t.kind);
  const kind = offline ? 'network' : kinds.every((k) => k === 'no-key') && kinds.length ? 'no-key' : priority.find((p) => kinds.includes(p) && p !== 'no-key') ?? 'unsupported';
  throw new ChainError(kind, `${what}: no provider could answer${offline ? ' (offline, and nothing saved for this yet)' : ''}.`, attemptsOut);
}

/** Equity providers in the user's preferred order. */
function eqOrder<T>(fns: Partial<Record<ProviderId, () => Promise<T>>>): Attempt<T>[] {
  return useSettings.getState().equityOrder.filter((p) => fns[p]).map((p) => ({ provider: p, key: p, run: fns[p]! }));
}

export function toSecurity(symbol: string, kind?: Security['kind']): Security {
  const s = symbol.toUpperCase();
  const k = kind ?? guessKind(s);
  return { symbol: s, kind: k, name: UNIVERSE.find((u) => u.symbol === s)?.name };
}

/* ------------------------------ Quotes ------------------------------ */

export async function getQuote(sec: Security): Promise<Sourced<Quote>> {
  if (sec.kind === 'crypto') {
    return chain('Quote', [
      { provider: 'binance', run: async () => (await binance.ticker24([sec.symbol]))[0] },
      { provider: 'coingecko', run: async () => {
        const id = cg.CG_IDS[sec.symbol];
        if (!id) throw new DataError('not-found', 'coingecko', 'unknown coin');
        const m = (await cg.markets(100)).find((x) => x.id === id);
        if (!m) throw new DataError('not-found', 'coingecko', 'not in top 100');
        return { symbol: sec.symbol, price: m.current_price, change: (m.current_price * m.price_change_percentage_24h) / 100, changePct: m.price_change_percentage_24h / 100, high: m.high_24h, low: m.low_24h, volume: m.total_volume };
      } },
    ], () => demo.quote(sec.symbol), undefined, { save: `quote:${sec.symbol}`, snapshot: () => snap.quote(sec.symbol) });
  }
  if (sec.kind === 'fx') {
    const base = sec.symbol.slice(0, 3), quote = sec.symbol.slice(3, 6);
    const toQuote = (series: SeriesPoint[]): Quote => {
      const last = series[series.length - 1], prev = series[series.length - 2] ?? last;
      return { symbol: sec.symbol, price: last.value, change: last.value - prev.value, changePct: last.value / prev.value - 1, prevClose: prev.value, time: Date.parse(last.date) };
    };
    return chain('FX quote', [{ provider: 'frankfurter', run: async () => toQuote(await fx.timeSeries(base, quote, isoDate(daysAgo(10)))) }], undefined, undefined, {
      save: `quote:${sec.symbol}`, snapshot: async () => { const r = await snap.fxSeries(base, quote); return r && { data: toQuote(r.data), asOf: r.asOf }; } });
  }
  if (sec.kind === 'rate') {
    const r = await getRateHistory(sec.symbol);
    const s = r.data;
    const last = s[s.length - 1], prev = s[s.length - 2] ?? last;
    return { data: { symbol: sec.symbol, price: last.value, change: last.value - prev.value, changePct: last.value / prev.value - 1, time: Date.parse(last.date) }, meta: r.meta };
  }
  return chain('Quote', eqOrder<Quote>({
    finnhub: () => finnhub.quote(sec.symbol), twelvedata: () => td.quote(sec.symbol), fmp: () => fmp.quote(sec.symbol),
    alphavantage: () => av.quote(sec.symbol), polygon: () => polygon.quote(sec.symbol),
  }), () => demo.quote(sec.symbol), (q) => Number.isFinite(q.price), { save: `quote:${sec.symbol}`, snapshot: () => snap.quote(sec.symbol) });
}

/** Many quotes at once (watchlists, ticker tape). Crypto is batched into one Binance call. */
export async function getQuotes(secs: Security[]): Promise<Record<string, Sourced<Quote> | { error: string }>> {
  const out: Record<string, Sourced<Quote> | { error: string }> = {};
  const crypto = secs.filter((s) => s.kind === 'crypto');
  if (crypto.length && !isOffline()) {
    try {
      const qs = await binance.ticker24(crypto.map((c) => c.symbol));
      for (const q of qs) out[q.symbol] = { data: q, meta: { source: 'Binance', asOf: Date.now(), delay: 'Live' } };
    } catch { /* fall through to per-symbol */ }
  }
  await Promise.all(secs.filter((s) => !out[s.symbol]).map(async (s) => {
    try { out[s.symbol] = await getQuote(s); } catch (e) { out[s.symbol] = { error: e instanceof Error ? e.message : String(e) }; }
  }));
  return out;
}

/* ------------------------------ Price history ------------------------------ */

function closeOnly(points: { time: number; close: number }[]): Candle[] {
  return points.map((p) => ({ time: p.time, open: p.close, high: p.close, low: p.close, close: p.close, volume: 0 }));
}

export async function getCandles(sec: Security, range: Range = '1Y', interval: Interval = '1day'): Promise<Sourced<Candle[]>> {
  const days = rangeToDays(range);
  const trim = (c: Candle[]) => {
    if (range === 'MAX' || interval !== '1day') return c;
    const cutoff = Date.now() / 1000 - days * 86400;
    const t = c.filter((x) => x.time >= cutoff);
    return t.length > 5 ? t : c;
  };
  const daily = interval === '1day';
  const ckey = (r: Range) => `candles:${sec.symbol}:${interval}:${r}`;
  const LONGEST: Range[] = ['MAX', '5Y', '2Y', '1Y', 'YTD', '6M', '3M', '1M'];
  const copts: ChainOpts<Candle[]> = {
    save: ckey(range), read: LONGEST.filter((r) => r !== range).map(ckey), adapt: trim,
    snapshot: daily ? () => snap.candles(sec.symbol) : undefined,
  };
  if (sec.kind === 'crypto') {
    const bi: Record<Interval, binance.KlineInterval> = { '1min': '1m', '5min': '5m', '15min': '15m', '1h': '1h', '1day': '1d', '1week': '1w' };
    return chain('Price history', [
      { provider: 'binance', run: async () => trim(await binance.klines(sec.symbol, bi[interval], interval === '1day' ? Math.min(1000, days + 5) : 500)) },
      { provider: 'coingecko', run: async () => {
        const id = cg.CG_IDS[sec.symbol];
        if (!id) throw new DataError('not-found', 'coingecko', 'unknown coin');
        const r = await cg.marketChart(id, range === 'MAX' ? 'max' : Math.min(days, 365));
        return closeOnly(r.prices.map(([t, p]) => ({ time: Math.floor(t / 1000), close: p })));
      } },
    ], undefined, (c) => c.length > 1, copts);
  }
  if (sec.kind === 'fx') {
    return chain('FX history', [{ provider: 'frankfurter', run: async () => {
      const s = await fx.timeSeries(sec.symbol.slice(0, 3), sec.symbol.slice(3, 6), isoDate(daysAgo(Math.min(days, 365 * 25))));
      return closeOnly(s.map((p) => ({ time: Date.parse(p.date) / 1000, close: p.value })));
    } }], undefined, (c) => c.length > 1, { ...copts, snapshot: daily ? async () => {
      const r = await snap.fxSeries(sec.symbol.slice(0, 3), sec.symbol.slice(3, 6));
      return r && { data: closeOnly(r.data.map((p) => ({ time: Date.parse(p.date) / 1000, close: p.value }))), asOf: r.asOf };
    } : undefined });
  }
  if (sec.kind === 'rate') {
    const r = await getRateHistory(sec.symbol);
    return { data: trim(closeOnly(r.data.map((p) => ({ time: Date.parse(p.date) / 1000, close: p.value })))), meta: r.meta };
  }
  const isIntraday = interval !== '1day' && interval !== '1week';
  const attempts = eqOrder<Candle[]>({
    twelvedata: async () => trim(await td.candles(sec.symbol, interval, isIntraday ? 400 : Math.min(5000, Math.ceil(days * 0.72) + 10))),
    ...(isIntraday ? {} : {
      fmp: async () => trim(await fmp.candles(sec.symbol, days)),
      polygon: async () => trim(await polygon.candles(sec.symbol, days)),
      alphavantage: async () => trim(await av.candles(sec.symbol)),
    }),
  });
  // Twelve Data is the only free source with long, intraday-capable history: try it first.
  attempts.sort((a, b) => (a.provider === 'twelvedata' ? -1 : b.provider === 'twelvedata' ? 1 : 0));
  return chain('Price history', attempts, () => trim(demo.candles(sec.symbol, Math.min(Math.ceil(days * 0.72) + 5, 2600))), (c) => c.length > 1, copts);
}

/* ------------------------------ Fundamentals ------------------------------ */

export async function getProfile(symbol: string): Promise<Sourced<Profile>> {
  return chain('Company profile', [
    { provider: 'fmp', key: 'fmp', run: () => fmp.profile(symbol) },
    { provider: 'finnhub', key: 'finnhub', run: () => finnhub.profile(symbol) },
    { provider: 'alphavantage', key: 'alphavantage', run: () => av.profile(symbol) },
    { provider: 'polygon', key: 'polygon', run: () => polygon.profile(symbol) },
  ], () => demo.profile(symbol), undefined, { save: `profile:${symbol}`, snapshot: async () => { const f = await snap.fundamentals(symbol); return f && { data: f.data.profile, asOf: f.asOf }; } });
}

/** Business description: Finnhub's free profile has none, so look elsewhere. */
export async function getDescription(symbol: string): Promise<Sourced<string>> {
  return chain('Description', [
    { provider: 'fmp', key: 'fmp', run: async () => (await fmp.profile(symbol)).description ?? '' },
    { provider: 'polygon', key: 'polygon', run: async () => (await polygon.profile(symbol)).description ?? '' },
    { provider: 'alphavantage', key: 'alphavantage', run: async () => (await av.profile(symbol)).description ?? '' },
  ], () => demo.profile(symbol).description ?? '', (d) => !!d && d.length > 10, { save: `desc:${symbol}`, snapshot: async () => { const f = await snap.fundamentals(symbol); return f?.data.profile.description ? { data: f.data.profile.description, asOf: f.asOf } : undefined; } });
}

export async function getMetrics(symbol: string): Promise<Sourced<Metrics>> {
  return chain('Key ratios', [
    { provider: 'finnhub', key: 'finnhub', run: () => finnhub.metrics(symbol) },
    { provider: 'fmp', key: 'fmp', run: () => fmp.metrics(symbol) },
    { provider: 'alphavantage', key: 'alphavantage', run: () => av.metrics(symbol) },
  ], () => demo.metrics(symbol), undefined, { save: `metrics:${symbol}`, snapshot: async () => { const f = await snap.fundamentals(symbol); return f && { data: f.data.metrics, asOf: f.asOf }; } });
}

export async function getFinancials(symbol: string, period: 'annual' | 'quarter'): Promise<Sourced<Financials>> {
  return chain('Financial statements', [
    { provider: 'fmp', key: 'fmp', run: () => fmp.financials(symbol, period) },
    { provider: 'alphavantage', key: 'alphavantage', run: () => av.financials(symbol, period) },
  ], () => demo.financials(symbol, period), undefined, { save: `fin:${symbol}:${period}`, snapshot: async () => {
    const f = await snap.fundamentals(symbol); const d = period === 'annual' ? f?.data.annual : f?.data.quarter;
    return f && d?.income.length ? { data: d, asOf: f.asOf } : undefined;
  } });
}

export async function getRatioHistory(symbol: string): Promise<Sourced<StatementPeriod[]>> {
  return chain('Ratio history', [{ provider: 'finnhub', key: 'finnhub', run: () => finnhub.ratioHistory(symbol) }], undefined, (r) => r.length > 0, { save: `ratios:${symbol}` });
}

export async function getPeers(symbol: string): Promise<Sourced<string[]>> {
  return chain('Peers', [
    { provider: 'finnhub', key: 'finnhub', run: () => finnhub.peers(symbol) },
    { provider: 'fmp', key: 'fmp', run: () => fmp.peers(symbol) },
  ], () => demo.peers(symbol), (p) => p.length > 0, { save: `peers:${symbol}`, snapshot: async () => {
    // Offline / no key: large companies in the same sector (from the built-in reference list).
    const i = await snap.index(); const me = UNIVERSE.find((u) => u.symbol === symbol.toUpperCase());
    if (!i || !me?.sector) return undefined;
    const peers = UNIVERSE.filter((u) => u.kind === 'equity' && u.sector === me.sector && u.symbol !== me.symbol && i.fundamentals.includes(u.symbol)).map((u) => u.symbol).slice(0, 10);
    return peers.length ? { data: peers, asOf: snap.asOfMs(i) } : undefined;
  } });
}

export async function getNews(symbol?: string): Promise<Sourced<NewsItem[]>> {
  return chain('News', symbol ? [
    { provider: 'finnhub', key: 'finnhub', run: () => finnhub.companyNews(symbol) },
    { provider: 'polygon', key: 'polygon', run: () => polygon.news(symbol) },
    { provider: 'alphavantage', key: 'alphavantage', run: () => av.news(symbol) },
  ] : [
    { provider: 'finnhub', key: 'finnhub', run: () => finnhub.marketNews('general') },
    { provider: 'alphavantage', key: 'alphavantage', run: () => av.news() },
  ], () => demo.news(symbol), (n) => n.length > 0, { save: `news:${symbol ?? '_market'}`, snapshot: () => snap.news(symbol?.toUpperCase() ?? '_market') });
}

export async function getCryptoNews(): Promise<Sourced<NewsItem[]>> {
  return chain('Crypto news', [{ provider: 'finnhub', key: 'finnhub', run: () => finnhub.marketNews('crypto') }], () => demo.news('crypto'), undefined, { save: 'news:_crypto', snapshot: () => snap.news('_crypto') });
}

export async function getEarnings(symbol: string): Promise<Sourced<EarningsRecord[]>> {
  return chain('Earnings', [
    { provider: 'alphavantage', key: 'alphavantage', run: () => av.earnings(symbol) },
    { provider: 'finnhub', key: 'finnhub', run: () => finnhub.earnings(symbol) },
  ], () => demo.earnings(symbol), (e) => e.length > 0, { save: `earnings:${symbol}`, snapshot: () => snap.earnings(symbol) });
}

export async function getRecommendations(symbol: string): Promise<Sourced<Recommendation[]>> {
  return chain('Analyst recommendations', [{ provider: 'finnhub', key: 'finnhub', run: () => finnhub.recommendations(symbol) }], () => demo.recommendations(symbol), (r) => r.length > 0, { save: `recs:${symbol}` });
}

export async function getInsiders(symbol: string): Promise<Sourced<InsiderTx[]>> {
  return chain('Insider transactions', [{ provider: 'finnhub', key: 'finnhub', run: () => finnhub.insiders(symbol) }], undefined, undefined, { save: `insiders:${symbol}` });
}

/* ------------------------------ Rates ------------------------------ */

const AV_TENORS = [['3M', 0.25, '3month'], ['2Y', 2, '2year'], ['5Y', 5, '5year'], ['7Y', 7, '7year'], ['10Y', 10, '10year'], ['30Y', 30, '30year']] as const;
const FRED_TENORS = [['1M', 1 / 12, 'DGS1MO'], ['3M', 0.25, 'DGS3MO'], ['6M', 0.5, 'DGS6MO'], ['1Y', 1, 'DGS1'], ['2Y', 2, 'DGS2'], ['3Y', 3, 'DGS3'], ['5Y', 5, 'DGS5'], ['7Y', 7, 'DGS7'], ['10Y', 10, 'DGS10'], ['20Y', 20, 'DGS20'], ['30Y', 30, 'DGS30']] as const;

/** Combine per-tenor histories into daily curves (newest first). */
function curvesFromSeries(series: { tenor: string; t: number; data: SeriesPoint[] }[]): YieldCurve[] {
  const byDate = new Map<string, YieldCurve>();
  for (const s of series) for (const p of s.data) {
    const c = byDate.get(p.date) ?? { date: p.date, points: [] };
    c.points.push({ tenor: s.tenor, t: s.t, y: p.value });
    byDate.set(p.date, c);
  }
  return [...byDate.values()].filter((c) => c.points.length >= Math.min(4, series.length)).map((c) => ({ ...c, points: c.points.sort((a, b) => a.t - b.t) })).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Daily Treasury yield curves, newest first, ~2 years of history when available. */
export async function getYieldCurves(): Promise<Sourced<YieldCurve[]>> {
  const y = new Date().getUTCFullYear();
  return chain('Treasury yield curve', [
    { provider: 'treasury', run: async () => {
      const [a, b] = await Promise.allSettled([treasury.yieldCurves(y), treasury.yieldCurves(y - 1)]);
      const cur = a.status === 'fulfilled' ? a.value : [];
      const prev = b.status === 'fulfilled' ? b.value : [];
      if (!cur.length && !prev.length) throw (a as PromiseRejectedResult).reason;
      return [...cur, ...prev];
    } },
    { provider: 'fred', key: 'fred', run: async () => curvesFromSeries(await Promise.all(FRED_TENORS.map(async ([tenor, t, id]) => ({ tenor, t, data: await fred.series(id, isoDate(daysAgo(800))) })))) },
    { provider: 'alphavantage', key: 'alphavantage', run: async () => curvesFromSeries(await Promise.all(AV_TENORS.map(async ([tenor, t, m]) => ({ tenor, t, data: (await av.series('TREASURY_YIELD', `&interval=daily&maturity=${m}`)).slice(-800) })))) },
  ], () => demo.yieldCurve(), (c) => c.length > 0, { save: 'yields', snapshot: () => snap.yieldCurves() });
}

export async function getRateHistory(symbol: string): Promise<Sourced<SeriesPoint[]>> {
  const info = RATE_SYMBOLS[symbol.toUpperCase()];
  if (!info) throw new DataError('not-found', 'rates', `Unknown rate ${symbol}`);
  const curves = await getYieldCurves();
  const series = curves.data.map((c) => ({ date: c.date, value: c.points.find((p) => p.tenor === info.tenor)?.y ?? NaN })).filter((p) => Number.isFinite(p.value)).reverse();
  return { data: series, meta: curves.meta };
}

/* ------------------------------ Macro ------------------------------ */

export interface MacroDef { id: string; name: string; unit: string; av?: [string, string]; fred: string; transform?: 'yoy'; why: string; freq: string }

export const MACRO_SERIES: MacroDef[] = [
  { id: 'CPI', name: 'Inflation (CPI, year-over-year)', unit: '%', av: ['CPI', '&interval=monthly'], fred: 'CPIAUCSL', transform: 'yoy', freq: 'Monthly',
    why: 'Inflation erodes purchasing power. High inflation pushes central banks to raise rates, which lowers bond prices and the value of future profits (bad for growth stocks).' },
  { id: 'UNRATE', name: 'Unemployment rate', unit: '%', av: ['UNEMPLOYMENT', ''], fred: 'UNRATE', freq: 'Monthly',
    why: 'A rising unemployment rate signals a weakening economy: lower spending, lower earnings, and usually rate cuts ahead.' },
  { id: 'FEDFUNDS', name: 'Fed funds rate', unit: '%', av: ['FEDERAL_FUNDS_RATE', '&interval=monthly'], fred: 'FEDFUNDS', freq: 'Monthly',
    why: "The Federal Reserve's policy rate — the base price of money in the US. It anchors short-term yields and influences every asset's valuation." },
  { id: 'GDP', name: 'Real GDP (annualised, chained 2017 $bn)', unit: '$bn', av: ['REAL_GDP', '&interval=quarterly'], fred: 'GDPC1', freq: 'Quarterly',
    why: 'The size of the economy after inflation. Two negative quarters in a row is a common (informal) recession signal.' },
  { id: 'M2', name: 'M2 money supply', unit: '$bn', fred: 'M2SL', transform: 'yoy', freq: 'Monthly',
    why: 'Cash plus easy-to-access deposits. Fast M2 growth has historically preceded inflation and rising asset prices; shrinking M2 is rare and tightening.' },
  { id: 'PAYROLLS', name: 'Nonfarm payrolls (thousands)', unit: 'k', av: ['NONFARM_PAYROLL', ''], fred: 'PAYEMS', freq: 'Monthly',
    why: 'Jobs added each month; the most market-moving monthly US release.' },
  { id: 'RETAIL', name: 'Retail sales ($m)', unit: '$m', av: ['RETAIL_SALES', ''], fred: 'RSAFS', freq: 'Monthly',
    why: 'Consumer spending is ~70% of US GDP. Strong retail sales = resilient consumer.' },
  { id: 'WTI', name: 'Crude oil (WTI, $/barrel)', unit: '$', av: ['WTI', '&interval=monthly'], fred: 'DCOILWTICO', freq: 'Monthly',
    why: 'Energy costs feed into inflation and company costs; oil spikes have often preceded slowdowns.' },
];

/** Convert a level series into year-over-year % change (needs monthly data). */
export function yoy(s: SeriesPoint[]): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  const byMonth = new Map(s.map((p) => [p.date.slice(0, 7), p.value]));
  for (const p of s) {
    const d = new Date(p.date); d.setUTCFullYear(d.getUTCFullYear() - 1);
    const prev = byMonth.get(d.toISOString().slice(0, 7));
    if (prev) out.push({ date: p.date, value: (p.value / prev - 1) * 100 });
  }
  return out;
}

export async function getMacro(def: MacroDef): Promise<Sourced<SeriesPoint[]>> {
  const t = (s: SeriesPoint[]) => (def.transform === 'yoy' ? yoy(s) : s);
  const attempts: Attempt<SeriesPoint[]>[] = [{ provider: 'fred', key: 'fred', run: async () => t(await fred.series(def.fred, '1995-01-01')) }];
  if (def.av) attempts.push({ provider: 'alphavantage', key: 'alphavantage', run: async () => t(await av.series(def.av![0], def.av![1])) });
  return chain(def.name, attempts, () => demo.macroSeries(def.id), (s) => s.length > 2, { save: `macro:${def.id}`, snapshot: async () => { const r = await snap.macro(def.id); return r && { data: t(r.data), asOf: r.asOf }; } });
}

/* ------------------------------ Search ------------------------------ */

export async function searchSecurities(q: string): Promise<SearchResult[]> {
  const Q = q.trim().toUpperCase();
  if (!Q) return [];
  const local = UNIVERSE.filter((u) => u.symbol.startsWith(Q) || u.name.toUpperCase().includes(Q)).slice(0, 10)
    .map((u) => ({ symbol: u.symbol, name: u.name, kind: u.kind }));
  if (Q.length < 2) return local;
  const remote: SearchResult[] = [];
  const tasks: Promise<void>[] = [];
  if (hasKey('finnhub')) tasks.push(finnhub.search(Q).then((r) => { remote.push(...r); }).catch(() => {}));
  else tasks.push(td.search(Q).then((r) => { remote.push(...r); }).catch(() => {}));
  await Promise.race([Promise.all(tasks), new Promise((r) => setTimeout(r, 1500))]);
  const seen = new Set(local.map((l) => l.symbol));
  return [...local, ...remote.filter((r) => !seen.has(r.symbol) && (seen.add(r.symbol), true))].slice(0, 14);
}

export { finnhub, fmp, av, td, polygon, cg, binance, fx, treasury, fred, demo, snap };
