/**
 * DEMO provider — SYNTHETIC data, generated deterministically from the symbol.
 * It exists so you can explore the app before adding API keys. Everything it
 * returns is marked `demo: true` and shown with a DEMO badge. The numbers are
 * plausible-looking but NOT real and must never be used for decisions.
 */
import { hashStr, mulberry32 } from '../util';
import type { Candle, Quote, Profile, Metrics, Financials, StatementPeriod, NewsItem, EarningsRecord, Recommendation, YieldCurve, SeriesPoint } from '../types';
import { lookupRef } from '../universe';

function rng(sym: string, salt = '') { return mulberry32(hashStr(sym + salt)); }

/** Rough starting levels so DEMO crypto prices are in a believable range. Still synthetic. */
const ANCHOR: Record<string, number> = { BTC: 60000, ETH: 2500, SOL: 120, BNB: 500, XRP: 0.6, DOGE: 0.12, ADA: 0.45, AVAX: 30, LINK: 14, DOT: 6, LTC: 80, TRX: 0.12, TON: 5, SHIB: 0.00002 };
const sig = (x: number) => +x.toPrecision(6);

/** Geometric random walk, ~1.6% daily vol, slight upward drift. */
export function candles(symbol: string, days = 730): Candle[] {
  const r = rng(symbol);
  const start = ANCHOR[symbol.toUpperCase()] ?? 20 + r() * 400;
  const vol = 0.01 + r() * 0.015;
  const out: Candle[] = [];
  let p = start;
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - Math.round(days * 1.45));
  while (out.length < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    // Box-Muller normal draw
    const z = Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
    const o = p;
    p = Math.max(start * 0.02, p * Math.exp(0.0003 + vol * z));
    const hi = Math.max(o, p) * (1 + r() * vol * 0.8);
    const lo = Math.min(o, p) * (1 - r() * vol * 0.8);
    out.push({ time: d.getTime() / 1000, open: sig(o), high: sig(hi), low: sig(lo), close: sig(p), volume: Math.round(2e6 + r() * 3e7) });
  }
  return out;
}

export function quote(symbol: string): Quote {
  const c = candles(symbol, 730); // same series the charts use, so prices agree
  const last = c[c.length - 1], prev = c[c.length - 2];
  return { symbol, price: last.close, change: last.close - prev.close, changePct: last.close / prev.close - 1, open: last.open, high: last.high, low: last.low, prevClose: prev.close, volume: last.volume, time: last.time * 1000 };
}

export function profile(symbol: string): Profile {
  const ref = lookupRef(symbol);
  const r = rng(symbol, 'p');
  const price = quote(symbol).price;
  const shares = Math.round((0.2 + r() * 8) * 1e9);
  return {
    symbol, name: ref?.name ?? `${symbol} (demo company)`, sector: ref?.sector ?? 'Technology', industry: ref?.sector ?? 'Software', exchange: 'NASDAQ', country: 'US', currency: 'USD',
    marketCap: shares * price, sharesOutstanding: shares, employees: Math.round(1000 + r() * 150000),
    description: `DEMO DATA. This is a synthetic description for ${symbol}. Add a free Finnhub or FMP key in Settings (type SET) to see the real company profile, business description and numbers.`,
  };
}

export function metrics(symbol: string): Metrics {
  const r = rng(symbol, 'm');
  const p = profile(symbol);
  const q = quote(symbol);
  const netMargin = 0.04 + r() * 0.25;
  const ps = 0.8 + r() * 9;
  const revenue = (p.marketCap ?? 1e10) / ps;
  return {
    symbol, name: p.name, sector: p.sector, price: q.price, marketCap: p.marketCap, pe: ps / netMargin, forwardPe: (ps / netMargin) * (0.8 + r() * 0.2), pb: 1 + r() * 12, ps,
    evEbitda: 6 + r() * 25, eps: q.price / (ps / netMargin), dividendYield: r() < 0.3 ? 0 : r() * 0.045, roe: 0.05 + r() * 0.35, roa: 0.02 + r() * 0.15,
    grossMargin: 0.25 + r() * 0.5, operatingMargin: netMargin * 1.3, netMargin, revenueGrowth: -0.05 + r() * 0.35, epsGrowth: -0.1 + r() * 0.5,
    debtToEquity: r() * 2, currentRatio: 0.7 + r() * 2.5, beta: 0.5 + r() * 1.3, high52: q.price * (1.05 + r() * 0.3), low52: q.price * (0.6 + r() * 0.3),
    return52w: -0.2 + r() * 0.6, revenue, ebitda: revenue * netMargin * 1.8, revenuePerShare: revenue / (p.sharesOutstanding ?? 1), bookValuePerShare: q.price / (1 + r() * 12),
  };
}

export function financials(symbol: string, period: 'annual' | 'quarter'): Financials {
  const r = rng(symbol, 'f');
  const m = metrics(symbol);
  const n = period === 'annual' ? 8 : 12;
  const g = 0.03 + r() * 0.15;
  const now = new Date().getUTCFullYear();
  const income: StatementPeriod[] = [], balance: StatementPeriod[] = [], cashflow: StatementPeriod[] = [];
  for (let i = 0; i < n; i++) {
    const scale = period === 'annual' ? 1 : 0.25;
    const rev = ((m.revenue ?? 1e10) / (1 + g) ** i) * scale * (0.97 + r() * 0.06);
    const gp = rev * (m.grossMargin ?? 0.4), op = rev * (m.operatingMargin ?? 0.15), ni = rev * (m.netMargin ?? 0.1);
    const date = period === 'annual' ? `${now - 1 - i}-12-31` : `${now - Math.floor((i + 1) / 4)}-${String(12 - ((i + 1) % 4) * 3 || 12).padStart(2, '0')}-30`;
    const label = period === 'annual' ? `${now - 1 - i}` : date.slice(0, 7);
    const shares = 1e9 * (1 + r() * 2);
    income.push({ date, label, items: { revenue: rev, costOfRevenue: rev - gp, grossProfit: gp, rnd: rev * 0.08, sga: gp - op - rev * 0.08, operatingIncome: op, interestExpense: rev * 0.01, pretaxIncome: ni / 0.79, incomeTax: (ni / 0.79) * 0.21, netIncome: ni, ebitda: op + rev * 0.05, da: rev * 0.05, eps: ni / shares, epsDiluted: ni / shares, sharesDiluted: shares } });
    const ta = rev * (1.2 + r() * 0.6), eq = ta * (0.3 + r() * 0.4), debt = ta * 0.25;
    balance.push({ date, label, items: { cash: ta * 0.12, receivables: ta * 0.1, inventory: ta * 0.06, currentAssets: ta * 0.35, ppe: ta * 0.3, goodwill: ta * 0.1, totalAssets: ta, currentLiabilities: ta * 0.22, shortTermDebt: debt * 0.15, longTermDebt: debt * 0.85, totalDebt: debt, totalLiabilities: ta - eq, equity: eq, retainedEarnings: eq * 0.6 } });
    const ocf = ni * 1.25, capex = -rev * 0.05;
    cashflow.push({ date, label, items: { operatingCashFlow: ocf, capex, freeCashFlow: ocf + capex, dividendsPaid: -ni * 0.25, buybacks: -ni * 0.3, sbc: rev * 0.02, da: rev * 0.05, netIncome: ni } });
  }
  return { symbol, currency: 'USD', income, balance, cashflow };
}

export function peers(symbol: string): string[] {
  const ref = lookupRef(symbol);
  const sector = ref?.sector ?? 'Technology';
  const all = ['AAPL', 'MSFT', 'GOOGL', 'META', 'NVDA', 'AMZN', 'ORCL', 'ADBE', 'CRM', 'AMD', 'JPM', 'BAC', 'WFC', 'GS', 'XOM', 'CVX', 'KO', 'PEP', 'PG', 'JNJ', 'PFE', 'MRK', 'UNH', 'HD', 'MCD', 'WMT', 'COST'];
  const same = all.filter((s) => s !== symbol && lookupRef(s)?.sector === sector);
  return (same.length >= 3 ? same : all.filter((s) => s !== symbol)).slice(0, 6);
}

export function news(symbol?: string): NewsItem[] {
  const now = Date.now();
  return Array.from({ length: 6 }, (_, i) => ({
    id: `demo-${symbol}-${i}`, headline: `DEMO headline ${i + 1}${symbol ? ` about ${symbol}` : ''} — add a Finnhub key for real news`,
    summary: 'This is placeholder text so you can see how the news screen works. It is not real news.', source: 'DEMO', url: 'https://finnhub.io/register', datetime: now - i * 3_600_000 * 5, tickers: symbol ? [symbol] : [],
  }));
}

export function earnings(symbol: string): EarningsRecord[] {
  const r = rng(symbol, 'e');
  const base = metrics(symbol).eps ?? 2;
  const now = new Date();
  return Array.from({ length: 8 }, (_, i) => {
    const est = (base / 4) * (1 - i * 0.02);
    const act = est * (0.9 + r() * 0.25);
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3 * (i + 1), 28));
    return { period: d.toISOString().slice(0, 10), estimate: est, actual: act, surprise: act - est, surprisePct: act / est - 1 };
  });
}

export function recommendations(symbol: string): Recommendation[] {
  const r = rng(symbol, 'r');
  return Array.from({ length: 4 }, (_, i) => ({ period: `2026-${String(12 - i * 3).padStart(2, '0')}-01`, strongBuy: Math.round(r() * 15), buy: Math.round(r() * 20), hold: Math.round(r() * 15), sell: Math.round(r() * 4), strongSell: Math.round(r() * 2) }));
}

/** A typical-looking (but synthetic) yield curve. */
/** Synthetic DEMO curves: ~2 years of business days, a random walk around a plausible curve. */
export function yieldCurve(): YieldCurve[] {
  const pts = [['1M', 1 / 12, 4.3], ['3M', 0.25, 4.25], ['6M', 0.5, 4.15], ['1Y', 1, 4.0], ['2Y', 2, 3.85], ['3Y', 3, 3.8], ['5Y', 5, 3.9], ['7Y', 7, 4.05], ['10Y', 10, 4.2], ['20Y', 20, 4.6], ['30Y', 30, 4.65]] as const;
  const r = rng('curve');
  const out: YieldCurve[] = [];
  let level = 0, slope = 0;
  const d = new Date();
  for (let i = 0; out.length < 500 && i < 800; i++) {
    const day = new Date(d.getTime() - i * 864e5);
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
    out.push({ date: day.toISOString().slice(0, 10), points: pts.map(([tenor, t, y]) => ({ tenor, t, y: +(y + level + slope * Math.min(t, 10) / 10).toFixed(3) })) });
    // walk backwards in time: shocks to the level and the slope of the curve
    level += (r() - 0.5) * 0.06; slope += (r() - 0.5) * 0.04;
  }
  return out;
}

/**
 * Synthetic macro series with believable levels per indicator:
 * [start level, monthly random step, monthly drift (fraction for levels), floor].
 */
const MACRO_PROFILE: Record<string, { start: number; step: number; drift?: number; growth?: number; floor: number; quarterly?: boolean }> = {
  CPI: { start: 2.2, step: 0.18, floor: -1 },
  UNRATE: { start: 4.2, step: 0.12, floor: 3 },
  FEDFUNDS: { start: 2.5, step: 0.2, floor: 0.05 },
  GDP: { start: 18500, step: 0.0012, growth: 0.005, floor: 1000, quarterly: true },
  M2: { start: 5.5, step: 0.5, floor: -5 },
  PAYROLLS: { start: 145000, step: 0.0008, growth: 0.0011, floor: 1000 },
  RETAIL: { start: 480000, step: 0.008, growth: 0.004, floor: 1000 },
  WTI: { start: 60, step: 4, floor: 15 },
};

export function macroSeries(id: string): SeriesPoint[] {
  const r = rng(id);
  const pr = MACRO_PROFILE[id] ?? { start: 2 + r() * 3, step: 0.15, floor: 0.1 };
  const out: SeriesPoint[] = [];
  let v = pr.start;
  for (let i = 120; i >= 0; i--) {
    if (pr.quarterly && i % 3) continue;
    const d = new Date(); d.setUTCMonth(d.getUTCMonth() - i); d.setUTCDate(1);
    const k = pr.quarterly ? 3 : 1;
    // level series grow by a percentage; rate series take additive steps
    v = pr.growth ? v * (1 + pr.growth * k + (r() - 0.45) * pr.step * k) : v + (r() - 0.5) * pr.step;
    v = Math.max(pr.floor, v);
    out.push({ date: d.toISOString().slice(0, 10), value: +v.toFixed(2) });
  }
  return out;
}
