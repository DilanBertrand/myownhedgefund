/**
 * Financial Modeling Prep (financialmodelingprep.com) — free key, ~250 calls/day,
 * CORS allowed. Free tier covers US companies: quote, profile, 5 years of annual
 * statements, EOD price history, peers and a basic screener. Some endpoints are paid.
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey } from '../../../store/settings';
import { num, isoDate, daysAgo } from '../util';
import type { Quote, Profile, Candle, Financials, StatementPeriod, Metrics, SearchResult } from '../types';

const BASE = 'https://financialmodelingprep.com/stable';
const P = 'fmp';

function check(b: unknown) {
  if (b && typeof b === 'object' && !Array.isArray(b)) {
    const msg = String((b as Record<string, unknown>)['Error Message'] ?? (b as Record<string, unknown>).error ?? '');
    if (msg) {
      if (/limit/i.test(msg)) throw new DataError('quota', P, msg);
      if (/premium|subscription|plan|exclusive/i.test(msg)) throw new DataError('premium', P, msg);
      throw new DataError('bad-key', P, msg);
    }
  }
}

async function get<T>(path: string, ttl: number): Promise<T> {
  const k = getKey('fmp');
  if (!k) throw new DataError('no-key', P, 'FMP key missing.');
  const url = `${BASE}${path}${path.includes('?') ? '&' : '?'}apikey=${k}`;
  return (await fetchData<T>(url, { provider: P, ttl, check })).body;
}

export async function quote(symbol: string): Promise<Quote> {
  const r = await get<Record<string, number | string>[]>(`/quote?symbol=${encodeURIComponent(symbol)}`, 60_000);
  const q = r?.[0];
  if (!q) throw new DataError('not-found', P, `No quote for ${symbol}`);
  return {
    symbol, name: String(q.name ?? ''), price: num(q.price) ?? NaN, change: num(q.change) ?? 0, changePct: (num(q.changePercentage) ?? 0) / 100,
    open: num(q.open), high: num(q.dayHigh), low: num(q.dayLow), prevClose: num(q.previousClose), volume: num(q.volume), time: (num(q.timestamp) ?? 0) * 1000 || undefined,
  };
}

export async function profile(symbol: string): Promise<Profile> {
  const r = await get<Record<string, string | number>[]>(`/profile?symbol=${encodeURIComponent(symbol)}`, 7 * 86_400_000);
  const p = r?.[0];
  if (!p) throw new DataError('not-found', P, `No profile for ${symbol}`);
  return {
    symbol, name: String(p.companyName ?? symbol), description: String(p.description ?? ''), exchange: String(p.exchange ?? p.exchangeFullName ?? ''),
    sector: String(p.sector ?? ''), industry: String(p.industry ?? ''), country: String(p.country ?? ''), currency: String(p.currency ?? ''),
    marketCap: num(p.marketCap), website: String(p.website ?? ''), logo: String(p.image ?? ''), ceo: String(p.ceo ?? ''),
    employees: num(p.fullTimeEmployees), ipoDate: String(p.ipoDate ?? ''),
    sharesOutstanding: num(p.marketCap) && num(p.price) ? (num(p.marketCap)! / num(p.price)!) : undefined,
  };
}

export async function candles(symbol: string, days: number): Promise<Candle[]> {
  const r = await get<{ date: string; open: number; high: number; low: number; close: number; volume: number }[]>(
    `/historical-price-eod/full?symbol=${encodeURIComponent(symbol)}&from=${isoDate(daysAgo(Math.min(days, 365 * 5)))}`, 6 * 3_600_000);
  if (!Array.isArray(r) || !r.length) throw new DataError('not-found', P, `No history for ${symbol}`);
  return r.map((c) => ({ time: Date.parse(c.date) / 1000, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })).sort((a, b) => a.time - b.time);
}

function periods(rows: Record<string, number | string>[], map: Record<string, string[]>): StatementPeriod[] {
  return rows.map((r) => {
    const items: Record<string, number | undefined> = {};
    for (const [canon, cands] of Object.entries(map)) {
      for (const c of cands) { const v = num(r[c]); if (v !== undefined) { items[canon] = v; break; } }
    }
    const date = String(r.date);
    return { date, label: String(r.fiscalYear ?? r.calendarYear ?? date.slice(0, 4)) + (r.period && r.period !== 'FY' ? ` ${r.period}` : ''), items };
  });
}

export const INCOME_MAP = {
  revenue: ['revenue'], costOfRevenue: ['costOfRevenue'], grossProfit: ['grossProfit'], rnd: ['researchAndDevelopmentExpenses'],
  sga: ['sellingGeneralAndAdministrativeExpenses'], operatingIncome: ['operatingIncome'], interestExpense: ['interestExpense'],
  pretaxIncome: ['incomeBeforeTax'], incomeTax: ['incomeTaxExpense'], netIncome: ['netIncome'], ebitda: ['ebitda'],
  da: ['depreciationAndAmortization'], eps: ['eps'], epsDiluted: ['epsDiluted', 'epsdiluted'], sharesDiluted: ['weightedAverageShsOutDil'],
};
export const BALANCE_MAP = {
  cash: ['cashAndCashEquivalents'], shortTermInvestments: ['shortTermInvestments'], receivables: ['netReceivables'], inventory: ['inventory'],
  currentAssets: ['totalCurrentAssets'], ppe: ['propertyPlantEquipmentNet'], goodwill: ['goodwill'], totalAssets: ['totalAssets'],
  currentLiabilities: ['totalCurrentLiabilities'], shortTermDebt: ['shortTermDebt'], longTermDebt: ['longTermDebt'], totalDebt: ['totalDebt'],
  totalLiabilities: ['totalLiabilities'], equity: ['totalStockholdersEquity'], retainedEarnings: ['retainedEarnings'],
};
export const CASHFLOW_MAP = {
  operatingCashFlow: ['operatingCashFlow', 'netCashProvidedByOperatingActivities'], capex: ['capitalExpenditure'], freeCashFlow: ['freeCashFlow'],
  dividendsPaid: ['commonDividendsPaid', 'dividendsPaid', 'netDividendsPaid'], buybacks: ['commonStockRepurchased'], sbc: ['stockBasedCompensation'],
  da: ['depreciationAndAmortization'], netIncome: ['netIncome'],
};

export async function financials(symbol: string, period: 'annual' | 'quarter'): Promise<Financials> {
  const q = `symbol=${encodeURIComponent(symbol)}&period=${period}&limit=${period === 'annual' ? 10 : 12}`;
  const [inc, bal, cf] = await Promise.all([
    get<Record<string, number | string>[]>(`/income-statement?${q}`, 86_400_000),
    get<Record<string, number | string>[]>(`/balance-sheet-statement?${q}`, 86_400_000),
    get<Record<string, number | string>[]>(`/cash-flow-statement?${q}`, 86_400_000),
  ]);
  if (!inc?.length) throw new DataError('not-found', P, `No statements for ${symbol}`);
  return { symbol, currency: String(inc[0].reportedCurrency ?? 'USD'), income: periods(inc, INCOME_MAP), balance: periods(bal ?? [], BALANCE_MAP), cashflow: periods(cf ?? [], CASHFLOW_MAP) };
}

export async function metrics(symbol: string): Promise<Metrics> {
  const [km, ra] = await Promise.all([
    get<Record<string, number>[]>(`/key-metrics-ttm?symbol=${encodeURIComponent(symbol)}`, 86_400_000),
    get<Record<string, number>[]>(`/ratios-ttm?symbol=${encodeURIComponent(symbol)}`, 86_400_000),
  ]);
  const k = km?.[0] ?? {}, r = ra?.[0] ?? {};
  if (!Object.keys(k).length && !Object.keys(r).length) throw new DataError('not-found', P, `No metrics for ${symbol}`);
  return {
    symbol, marketCap: num(k.marketCap), enterpriseValue: num(k.enterpriseValueTTM),
    pe: num(r.priceToEarningsRatioTTM), pb: num(r.priceToBookRatioTTM), ps: num(r.priceToSalesRatioTTM),
    evEbitda: num(k.evToEBITDATTM), evRevenue: num(k.evToSalesTTM), peg: num(r.priceToEarningsGrowthRatioTTM),
    eps: num(r.netIncomePerShareTTM), dividendYield: num(r.dividendYieldTTM), payoutRatio: num(r.dividendPayoutRatioTTM),
    roe: num(k.returnOnEquityTTM), roa: num(k.returnOnAssetsTTM), roic: num(k.returnOnInvestedCapitalTTM),
    grossMargin: num(r.grossProfitMarginTTM), operatingMargin: num(r.operatingProfitMarginTTM), netMargin: num(r.netProfitMarginTTM),
    debtToEquity: num(r.debtToEquityRatioTTM), currentRatio: num(r.currentRatioTTM), revenuePerShare: num(r.revenuePerShareTTM),
    bookValuePerShare: num(r.bookValuePerShareTTM),
  };
}

export async function peers(symbol: string): Promise<string[]> {
  const r = await get<{ symbol: string }[]>(`/stock-peers?symbol=${encodeURIComponent(symbol)}`, 7 * 86_400_000);
  return (r ?? []).map((x) => x.symbol).filter((s) => s !== symbol).slice(0, 10);
}

export async function screener(params: Record<string, string | number>): Promise<Record<string, string | number>[]> {
  const qs = Object.entries(params).filter(([, v]) => v !== '' && v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return get<Record<string, string | number>[]>(`/company-screener?${qs}`, 6 * 3_600_000);
}

export async function search(q: string): Promise<SearchResult[]> {
  const r = await get<{ symbol: string; name: string; exchange: string }[]>(`/search-symbol?query=${encodeURIComponent(q)}&limit=10`, 86_400_000);
  return (r ?? []).map((x) => ({ symbol: x.symbol, name: x.name, kind: 'equity', exchange: x.exchange }));
}
