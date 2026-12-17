/**
 * Alpha Vantage (alphavantage.co) — free key, only 25 requests/DAY, CORS allowed.
 * Strength: up to ~20 years of annual statements, company overview, earnings
 * with estimates, news sentiment, US macro series (CPI, GDP, Fed funds…),
 * Treasury yields and commodity prices. We cache aggressively (24h).
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey } from '../../../store/settings';
import { num } from '../util';
import type { Quote, Candle, Profile, Metrics, Financials, StatementPeriod, EarningsRecord, NewsItem, SeriesPoint, SearchResult } from '../types';

const BASE = 'https://www.alphavantage.co/query';
const P = 'alphavantage';

function check(b: unknown) {
  const o = b as Record<string, unknown>;
  if (!o || typeof o !== 'object') return;
  const note = String(o.Note ?? o.Information ?? '');
  if (note) {
    if (/premium/i.test(note)) throw new DataError('premium', P, 'Alpha Vantage: premium endpoint.');
    if (/rate limit|25 requests|per day/i.test(note)) throw new DataError('quota', P, 'Alpha Vantage free quota (25/day) reached.');
    if (/frequency|per minute|1 request per second/i.test(note)) throw new DataError('rate-limited', P, 'Alpha Vantage: too many requests per minute.');
    throw new DataError('rate-limited', P, note.slice(0, 140));
  }
  if (o['Error Message']) throw new DataError('not-found', P, String(o['Error Message']).slice(0, 140));
}

async function get<T>(params: string, ttl: number): Promise<T> {
  const k = getKey('alphavantage');
  if (!k) throw new DataError('no-key', P, 'Alpha Vantage key missing.');
  return (await fetchData<T>(`${BASE}?${params}&apikey=${k}`, { provider: P, ttl, check, retries: 1 })).body;
}

export async function quote(symbol: string): Promise<Quote> {
  const r = await get<{ 'Global Quote': Record<string, string> }>(`function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}`, 5 * 60_000);
  const q = r['Global Quote'];
  if (!q || !q['05. price']) throw new DataError('not-found', P, `No quote for ${symbol}`);
  return { symbol, price: num(q['05. price'])!, change: num(q['09. change']) ?? 0, changePct: (num(String(q['10. change percent']).replace('%', '')) ?? 0) / 100,
    open: num(q['02. open']), high: num(q['03. high']), low: num(q['04. low']), prevClose: num(q['08. previous close']), volume: num(q['06. volume']), time: Date.parse(q['07. latest trading day']) };
}

export async function candles(symbol: string): Promise<Candle[]> {
  // "compact" = last 100 trading days (the "full" history is premium on the free plan).
  const r = await get<Record<string, Record<string, Record<string, string>>>>(`function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=compact`, 6 * 3_600_000);
  const ts = r['Time Series (Daily)'];
  if (!ts) throw new DataError('not-found', P, `No history for ${symbol}`);
  return Object.entries(ts).map(([d, v]) => ({ time: Date.parse(d) / 1000, open: +v['1. open'], high: +v['2. high'], low: +v['3. low'], close: +v['4. close'], volume: +v['5. volume'] })).sort((a, b) => a.time - b.time);
}

export async function overview(symbol: string): Promise<Record<string, string>> {
  const r = await get<Record<string, string>>(`function=OVERVIEW&symbol=${encodeURIComponent(symbol)}`, 86_400_000);
  if (!r || !r.Symbol) throw new DataError('not-found', P, `No overview for ${symbol}`);
  return r;
}

export async function profile(symbol: string): Promise<Profile> {
  const o = await overview(symbol);
  return { symbol, name: o.Name, description: o.Description, exchange: o.Exchange, sector: o.Sector, industry: o.Industry, country: o.Country, currency: o.Currency,
    marketCap: num(o.MarketCapitalization), sharesOutstanding: num(o.SharesOutstanding), website: o.OfficialSite };
}

export async function metrics(symbol: string): Promise<Metrics> {
  const o = await overview(symbol);
  return {
    symbol, name: o.Name, sector: o.Sector, marketCap: num(o.MarketCapitalization), pe: num(o.TrailingPE) ?? num(o.PERatio), forwardPe: num(o.ForwardPE), peg: num(o.PEGRatio),
    pb: num(o.PriceToBookRatio), ps: num(o.PriceToSalesRatioTTM), evEbitda: num(o.EVToEBITDA), evRevenue: num(o.EVToRevenue), eps: num(o.EPS),
    dividendYield: num(o.DividendYield), dividendPerShare: num(o.DividendPerShare), roe: num(o.ReturnOnEquityTTM), roa: num(o.ReturnOnAssetsTTM),
    operatingMargin: num(o.OperatingMarginTTM), netMargin: num(o.ProfitMargin), revenueGrowth: num(o.QuarterlyRevenueGrowthYOY), epsGrowth: num(o.QuarterlyEarningsGrowthYOY),
    beta: num(o.Beta), high52: num(o['52WeekHigh']), low52: num(o['52WeekLow']), bookValuePerShare: num(o.BookValue), revenuePerShare: num(o.RevenuePerShareTTM),
    ebitda: num(o.EBITDA), revenue: num(o.RevenueTTM), targetPrice: num(o.AnalystTargetPrice),
    grossMargin: num(o.GrossProfitTTM) && num(o.RevenueTTM) ? num(o.GrossProfitTTM)! / num(o.RevenueTTM)! : undefined,
  };
}

const INC: Record<string, string> = { revenue: 'totalRevenue', costOfRevenue: 'costOfRevenue', grossProfit: 'grossProfit', rnd: 'researchAndDevelopment', sga: 'sellingGeneralAndAdministrative',
  operatingIncome: 'operatingIncome', interestExpense: 'interestExpense', pretaxIncome: 'incomeBeforeTax', incomeTax: 'incomeTaxExpense', netIncome: 'netIncome', ebitda: 'ebitda', da: 'depreciationAndAmortization' };
const BAL: Record<string, string> = { cash: 'cashAndCashEquivalentsAtCarryingValue', shortTermInvestments: 'shortTermInvestments', receivables: 'currentNetReceivables', inventory: 'inventory',
  currentAssets: 'totalCurrentAssets', ppe: 'propertyPlantEquipment', goodwill: 'goodwill', totalAssets: 'totalAssets', currentLiabilities: 'totalCurrentLiabilities',
  shortTermDebt: 'shortTermDebt', longTermDebt: 'longTermDebt', totalDebt: 'shortLongTermDebtTotal', totalLiabilities: 'totalLiabilities', equity: 'totalShareholderEquity', retainedEarnings: 'retainedEarnings', sharesOutstanding: 'commonStockSharesOutstanding' };
const CF: Record<string, string> = { operatingCashFlow: 'operatingCashflow', capex: 'capitalExpenditures', dividendsPaid: 'dividendPayout', buybacks: 'paymentsForRepurchaseOfCommonStock', da: 'depreciationDepletionAndAmortization', netIncome: 'netIncome' };

function toPeriods(rows: Record<string, string>[] | undefined, map: Record<string, string>, quarterly: boolean): StatementPeriod[] {
  return (rows ?? []).slice(0, quarterly ? 12 : 15).map((r) => {
    const items: Record<string, number | undefined> = {};
    for (const [c, k] of Object.entries(map)) items[c] = num(r[k]);
    return { date: r.fiscalDateEnding, label: quarterly ? r.fiscalDateEnding.slice(0, 7) : r.fiscalDateEnding.slice(0, 4), items };
  });
}

export async function financials(symbol: string, period: 'annual' | 'quarter'): Promise<Financials> {
  const s = encodeURIComponent(symbol);
  const [inc, bal, cf] = await Promise.all([
    get<Record<string, Record<string, string>[]>>(`function=INCOME_STATEMENT&symbol=${s}`, 86_400_000),
    get<Record<string, Record<string, string>[]>>(`function=BALANCE_SHEET&symbol=${s}`, 86_400_000),
    get<Record<string, Record<string, string>[]>>(`function=CASH_FLOW&symbol=${s}`, 86_400_000),
  ]);
  const key = period === 'annual' ? 'annualReports' : 'quarterlyReports';
  if (!inc[key]?.length) throw new DataError('not-found', P, `No statements for ${symbol}`);
  const q = period === 'quarter';
  const cash = toPeriods(cf[key], CF, q).map((p) => {
    // AV reports capex as a positive number; we store it negative (cash out), like other providers.
    const capex = p.items.capex !== undefined ? -Math.abs(p.items.capex) : undefined;
    return { ...p, items: { ...p.items, capex, freeCashFlow: p.items.operatingCashFlow !== undefined && capex !== undefined ? p.items.operatingCashFlow + capex : undefined } };
  });
  return { symbol, currency: inc[key][0].reportedCurrency, income: toPeriods(inc[key], INC, q), balance: toPeriods(bal[key], BAL, q), cashflow: cash };
}

export async function earnings(symbol: string): Promise<EarningsRecord[]> {
  const r = await get<{ quarterlyEarnings: Record<string, string>[] }>(`function=EARNINGS&symbol=${encodeURIComponent(symbol)}`, 86_400_000);
  return (r.quarterlyEarnings ?? []).slice(0, 16).map((e) => ({ period: e.fiscalDateEnding, reportDate: e.reportedDate, actual: num(e.reportedEPS), estimate: num(e.estimatedEPS), surprise: num(e.surprise), surprisePct: (num(e.surprisePercentage) ?? NaN) / 100 }));
}

export async function news(symbol?: string): Promise<NewsItem[]> {
  const r = await get<{ feed: { title: string; url: string; time_published: string; summary: string; source: string; banner_image: string; overall_sentiment_score: number; overall_sentiment_label: string; ticker_sentiment: { ticker: string }[] }[] }>(
    `function=NEWS_SENTIMENT${symbol ? `&tickers=${encodeURIComponent(symbol)}` : '&topics=financial_markets'}&limit=50`, 30 * 60_000);
  return (r.feed ?? []).map((n, i) => {
    const t = n.time_published;
    const iso = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(9, 11)}:${t.slice(11, 13)}:${t.slice(13, 15)}Z`;
    return { id: `av-${i}-${t}`, headline: n.title, summary: n.summary, source: n.source, url: n.url, datetime: Date.parse(iso), image: n.banner_image || undefined,
      sentiment: n.overall_sentiment_score, sentimentLabel: n.overall_sentiment_label, tickers: n.ticker_sentiment?.map((x) => x.ticker) };
  });
}

/** Generic {data:[{date,value}]} series: CPI, UNEMPLOYMENT, TREASURY_YIELD, WTI … */
export async function series(fn: string, extra = ''): Promise<SeriesPoint[]> {
  const r = await get<{ data: { date: string; value: string }[] }>(`function=${fn}${extra}`, 12 * 3_600_000);
  if (!r.data?.length) throw new DataError('not-found', P, `No data for ${fn}`);
  return r.data.map((d) => ({ date: d.date, value: num(d.value) ?? NaN })).filter((d) => Number.isFinite(d.value)).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export async function search(q: string): Promise<SearchResult[]> {
  const r = await get<{ bestMatches: Record<string, string>[] }>(`function=SYMBOL_SEARCH&keywords=${encodeURIComponent(q)}`, 86_400_000);
  return (r.bestMatches ?? []).filter((m) => m['4. region'] === 'United States').map((m) => ({ symbol: m['1. symbol'], name: m['2. name'], kind: 'equity' as const, exchange: m['3. type'] }));
}
