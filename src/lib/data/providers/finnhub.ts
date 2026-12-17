/**
 * Finnhub (finnhub.io) — free key, 60 calls/min, browser-friendly (CORS).
 * Free tier: real-time US quotes, company profile, basic financials & ratios,
 * company/market news, peers, earnings surprises, recommendations, insider trades,
 * and a WebSocket for live US trades. Historical candles are PAID (not used).
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey } from '../../../store/settings';
import { num, pct, isoDate, daysAgo } from '../util';
import type { Quote, Profile, Metrics, NewsItem, EarningsRecord, Recommendation, InsiderTx, SearchResult, StatementPeriod } from '../types';

const BASE = 'https://finnhub.io/api/v1';
const P = 'finnhub';

function key() {
  const k = getKey('finnhub');
  if (!k) throw new DataError('no-key', P, 'Finnhub key missing.');
  return k;
}

function check(b: unknown) {
  if (b && typeof b === 'object' && 'error' in (b as Record<string, unknown>)) {
    const msg = String((b as Record<string, unknown>).error);
    if (/limit/i.test(msg)) throw new DataError('rate-limited', P, msg);
    if (/access/i.test(msg)) throw new DataError('premium', P, msg);
    throw new DataError('bad-key', P, msg);
  }
}

async function get<T>(path: string, ttl: number): Promise<T> {
  const url = `${BASE}${path}${path.includes('?') ? '&' : '?'}token=${key()}`;
  return (await fetchData<T>(url, { provider: P, ttl, check })).body;
}

export async function quote(symbol: string): Promise<Quote> {
  const q = await get<{ c: number; d: number; dp: number; h: number; l: number; o: number; pc: number; t: number }>(`/quote?symbol=${encodeURIComponent(symbol)}`, 15_000);
  if (!q || (q.c === 0 && q.pc === 0)) throw new DataError('not-found', P, `No quote for ${symbol}.`);
  return { symbol, price: q.c, change: q.d, changePct: q.dp / 100, open: q.o, high: q.h, low: q.l, prevClose: q.pc, time: q.t * 1000 };
}

export async function profile(symbol: string): Promise<Profile> {
  const p = await get<Record<string, string | number>>(`/stock/profile2?symbol=${encodeURIComponent(symbol)}`, 7 * 86_400_000);
  if (!p || !p.name) throw new DataError('not-found', P, `No profile for ${symbol}.`);
  return {
    symbol, name: String(p.name), exchange: String(p.exchange ?? ''), industry: String(p.finnhubIndustry ?? ''), sector: String(p.finnhubIndustry ?? ''),
    country: String(p.country ?? ''), currency: String(p.currency ?? ''), marketCap: (num(p.marketCapitalization) ?? 0) * 1e6,
    sharesOutstanding: (num(p.shareOutstanding) ?? 0) * 1e6, website: String(p.weburl ?? ''), logo: String(p.logo ?? ''), ipoDate: String(p.ipo ?? ''),
  };
}

type MetricResp = { metric: Record<string, number | string>; series?: { annual?: Record<string, { period: string; v: number }[]> } };

export async function metricsRaw(symbol: string) {
  return get<MetricResp>(`/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all`, 86_400_000);
}

export async function metrics(symbol: string): Promise<Metrics> {
  const r = await metricsRaw(symbol);
  const m = r.metric ?? {};
  if (!Object.keys(m).length) throw new DataError('not-found', P, `No metrics for ${symbol}.`);
  const first = (...ks: string[]) => { for (const k of ks) { const v = num(m[k]); if (v !== undefined) return v; } return undefined; };
  return {
    symbol,
    marketCap: (first('marketCapitalization') ?? 0) * 1e6 || undefined,
    enterpriseValue: (first('enterpriseValue') ?? 0) * 1e6 || undefined,
    pe: first('peTTM', 'peBasicExclExtraTTM', 'peExclExtraTTM', 'peNormalizedAnnual'),
    pb: first('pbQuarterly', 'pbAnnual', 'pb'),
    ps: first('psTTM', 'psAnnual'),
    evEbitda: first('evEbitdaTTM', 'currentEv/ebitdaTTM', 'ev/ebitdaTTM'),
    evRevenue: first('evRevenueTTM', 'currentEv/revenueTTM'),
    eps: first('epsTTM', 'epsBasicExclExtraItemsTTM', 'epsExclExtraItemsTTM'),
    dividendYield: pct(first('currentDividendYieldTTM', 'dividendYieldIndicatedAnnual')),
    dividendPerShare: first('dividendPerShareTTM', 'dividendPerShareAnnual'),
    payoutRatio: pct(first('payoutRatioTTM', 'payoutRatioAnnual')),
    roe: pct(first('roeTTM', 'roeRfy')),
    roa: pct(first('roaTTM', 'roaRfy')),
    roic: pct(first('roiTTM', 'roiAnnual')),
    grossMargin: pct(first('grossMarginTTM', 'grossMarginAnnual')),
    operatingMargin: pct(first('operatingMarginTTM', 'operatingMarginAnnual')),
    netMargin: pct(first('netProfitMarginTTM', 'netProfitMarginAnnual')),
    revenueGrowth: pct(first('revenueGrowthTTMYoy', 'revenueGrowthQuarterlyYoy')),
    epsGrowth: pct(first('epsGrowthTTMYoy', 'epsGrowthQuarterlyYoy')),
    revenueGrowth5y: pct(first('revenueGrowth5Y')),
    debtToEquity: first('totalDebt/totalEquityQuarterly', 'totalDebt/totalEquityAnnual'),
    currentRatio: first('currentRatioQuarterly', 'currentRatioAnnual'),
    beta: first('beta'),
    high52: first('52WeekHigh'),
    low52: first('52WeekLow'),
    return52w: pct(first('52WeekPriceReturnDaily')),
    bookValuePerShare: first('bookValuePerShareQuarterly', 'bookValuePerShareAnnual'),
    revenuePerShare: first('revenuePerShareTTM', 'revenuePerShareAnnual'),
  };
}

/** Annual ratio history (Finnhub "series"), turned into statement-like periods for FA. */
export async function ratioHistory(symbol: string): Promise<StatementPeriod[]> {
  const r = await metricsRaw(symbol);
  const a = r.series?.annual ?? {};
  const byDate = new Map<string, Record<string, number>>();
  for (const [k, arr] of Object.entries(a)) {
    for (const p of arr ?? []) {
      const row = byDate.get(p.period) ?? {};
      row[k] = p.v;
      byDate.set(p.period, row);
    }
  }
  return [...byDate.entries()].sort((x, y) => (x[0] < y[0] ? 1 : -1)).slice(0, 10)
    .map(([date, items]) => ({ date, label: date.slice(0, 4), items }));
}

export async function peers(symbol: string): Promise<string[]> {
  const r = await get<string[]>(`/stock/peers?symbol=${encodeURIComponent(symbol)}`, 7 * 86_400_000);
  return (r ?? []).filter((s) => s !== symbol && !s.includes('.')).slice(0, 10);
}

export async function companyNews(symbol: string): Promise<NewsItem[]> {
  const r = await get<{ id: number; headline: string; summary: string; source: string; url: string; datetime: number; image: string; related: string }[]>(
    `/company-news?symbol=${encodeURIComponent(symbol)}&from=${isoDate(daysAgo(14))}&to=${isoDate(new Date())}`, 10 * 60_000);
  return (r ?? []).slice(0, 60).map((n) => ({ id: `fh-${n.id}`, headline: n.headline, summary: n.summary, source: n.source, url: n.url, datetime: n.datetime * 1000, image: n.image || undefined, tickers: n.related ? n.related.split(',') : [symbol] }));
}

export async function marketNews(category = 'general'): Promise<NewsItem[]> {
  const r = await get<{ id: number; headline: string; summary: string; source: string; url: string; datetime: number; image: string; related: string }[]>(`/news?category=${category}`, 10 * 60_000);
  return (r ?? []).slice(0, 80).map((n) => ({ id: `fh-${n.id}`, headline: n.headline, summary: n.summary, source: n.source, url: n.url, datetime: n.datetime * 1000, image: n.image || undefined, tickers: n.related ? n.related.split(',').filter(Boolean) : [] }));
}

export async function earnings(symbol: string): Promise<EarningsRecord[]> {
  const r = await get<{ actual: number; estimate: number; period: string; surprise: number; surprisePercent: number }[]>(`/stock/earnings?symbol=${encodeURIComponent(symbol)}`, 86_400_000);
  return (r ?? []).map((e) => ({ period: e.period, actual: num(e.actual), estimate: num(e.estimate), surprise: num(e.surprise), surprisePct: pct(e.surprisePercent) }));
}

export async function recommendations(symbol: string): Promise<Recommendation[]> {
  const r = await get<Recommendation[]>(`/stock/recommendation?symbol=${encodeURIComponent(symbol)}`, 86_400_000);
  return (r ?? []).slice(0, 12);
}

export async function insiders(symbol: string): Promise<InsiderTx[]> {
  const r = await get<{ data: { name: string; share: number; change: number; transactionDate: string; transactionPrice: number; transactionCode: string }[] }>(
    `/stock/insider-transactions?symbol=${encodeURIComponent(symbol)}`, 86_400_000);
  return (r?.data ?? []).slice(0, 100).map((t) => ({ name: t.name, shares: t.share, change: t.change, date: t.transactionDate, price: num(t.transactionPrice), code: t.transactionCode }));
}

export async function earningsCalendar(from: string, to: string) {
  const r = await get<{ earningsCalendar: { date: string; symbol: string; epsEstimate: number | null; epsActual: number | null; revenueEstimate: number | null; hour: string; quarter: number; year: number }[] }>(`/calendar/earnings?from=${from}&to=${to}`, 6 * 3_600_000);
  return r?.earningsCalendar ?? [];
}

export async function economicCalendar() {
  const r = await get<{ economicCalendar: { actual: number | null; country: string; estimate: number | null; event: string; impact: string; prev: number | null; time: string; unit: string }[] }>(`/calendar/economic`, 3_600_000);
  return r?.economicCalendar ?? [];
}

export async function search(q: string): Promise<SearchResult[]> {
  const r = await get<{ result: { description: string; displaySymbol: string; symbol: string; type: string }[] }>(`/search?q=${encodeURIComponent(q)}`, 86_400_000);
  return (r?.result ?? []).filter((x) => !x.symbol.includes('.')).slice(0, 12).map((x) => ({ symbol: x.symbol, name: x.description, kind: 'equity', exchange: x.type }));
}

/**
 * Live US trades over WebSocket. Returns an unsubscribe function.
 * Each message: { type: 'trade', data: [{ s: symbol, p: price, t: ms, v: volume }] }
 */
export function subscribeTrades(symbols: string[], onTrade: (sym: string, price: number, t: number) => void): () => void {
  const k = getKey('finnhub');
  if (!k || !symbols.length) return () => {};
  let ws: WebSocket | null = null;
  let closed = false;
  try {
    ws = new WebSocket(`wss://ws.finnhub.io?token=${k}`);
    ws.onopen = () => symbols.forEach((s) => ws?.send(JSON.stringify({ type: 'subscribe', symbol: s })));
    ws.onmessage = (ev) => {
      try {
        const m = JSON.parse(ev.data);
        if (m.type === 'trade') for (const t of m.data) onTrade(t.s, t.p, t.t);
      } catch { /* ignore */ }
    };
  } catch { /* ignore */ }
  return () => {
    if (closed) return;
    closed = true;
    try { if (ws?.readyState === 1) symbols.forEach((s) => ws?.send(JSON.stringify({ type: 'unsubscribe', symbol: s }))); ws?.close(); } catch { /* ignore */ }
  };
}
