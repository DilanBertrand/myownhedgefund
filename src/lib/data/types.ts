/** Shared data shapes. Every provider adapter converts its API's format into these. */

export type AssetKind = 'equity' | 'crypto' | 'fx' | 'rate' | 'index' | 'commodity';

export interface Security {
  /** canonical symbol: AAPL, BTC, EURUSD, US10Y */
  symbol: string;
  kind: AssetKind;
  name?: string;
}

export interface Quote {
  symbol: string;
  price: number;
  change: number;
  changePct: number;
  open?: number;
  high?: number;
  low?: number;
  prevClose?: number;
  volume?: number;
  /** unix ms of the quote */
  time?: number;
  name?: string;
}

export interface Candle {
  /** unix seconds (UTC) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type Range = '1D' | '5D' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | '2Y' | '5Y' | 'MAX';
export type Interval = '1min' | '5min' | '15min' | '1h' | '1day' | '1week';

export interface Profile {
  symbol: string;
  name: string;
  description?: string;
  exchange?: string;
  sector?: string;
  industry?: string;
  country?: string;
  currency?: string;
  marketCap?: number;
  sharesOutstanding?: number;
  website?: string;
  logo?: string;
  ceo?: string;
  employees?: number;
  ipoDate?: string;
}

/** Valuation, profitability and growth ratios. Fractions, not percents (0.25 = 25%). */
export interface Metrics {
  symbol: string;
  price?: number;
  marketCap?: number;
  enterpriseValue?: number;
  pe?: number;
  forwardPe?: number;
  peg?: number;
  pb?: number;
  ps?: number;
  evEbitda?: number;
  evRevenue?: number;
  eps?: number;
  dividendYield?: number;
  dividendPerShare?: number;
  payoutRatio?: number;
  roe?: number;
  roa?: number;
  roic?: number;
  grossMargin?: number;
  operatingMargin?: number;
  netMargin?: number;
  revenueGrowth?: number;
  epsGrowth?: number;
  revenueGrowth5y?: number;
  debtToEquity?: number;
  currentRatio?: number;
  beta?: number;
  high52?: number;
  low52?: number;
  return52w?: number;
  bookValuePerShare?: number;
  revenuePerShare?: number;
  ebitda?: number;
  revenue?: number;
  targetPrice?: number;
  sector?: string;
  name?: string;
}

/** One fiscal period of a financial statement: line item → value. */
export interface StatementPeriod {
  /** fiscal period end date, YYYY-MM-DD */
  date: string;
  label: string;
  items: Record<string, number | undefined>;
}

export interface Financials {
  symbol: string;
  currency?: string;
  income: StatementPeriod[];
  balance: StatementPeriod[];
  cashflow: StatementPeriod[];
}

export interface NewsItem {
  id: string;
  headline: string;
  summary?: string;
  source: string;
  url: string;
  /** unix ms */
  datetime: number;
  image?: string;
  tickers?: string[];
  sentiment?: number;
  sentimentLabel?: string;
}

export interface EarningsRecord {
  period: string;
  actual?: number;
  estimate?: number;
  surprise?: number;
  surprisePct?: number;
  reportDate?: string;
}

export interface Recommendation {
  period: string;
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

export interface InsiderTx {
  name: string;
  shares: number;
  change: number;
  date: string;
  price?: number;
  code?: string;
}

export interface SearchResult {
  symbol: string;
  name: string;
  kind: AssetKind;
  exchange?: string;
}

export interface SeriesPoint { date: string; value: number }

export interface CurvePoint {
  /** label like "3M", "2Y" */
  tenor: string;
  /** maturity in years */
  t: number;
  /** yield in percent */
  y: number;
}

export interface YieldCurve {
  date: string;
  points: CurvePoint[];
}

export interface OptionQuote {
  type: 'call' | 'put';
  strike: number;
  expiry: string;
  bid?: number;
  ask?: number;
  last?: number;
  volume?: number;
  openInterest?: number;
  iv?: number;
}

export interface OptionChain {
  underlying: string;
  spot: number;
  asOf: string;
  quotes: OptionQuote[];
}

/** Where a piece of data came from — always shown on screen. */
export interface Meta {
  source: string;
  /** unix ms when fetched */
  asOf: number;
  demo?: boolean;
  cached?: boolean;
  /** live sources failed (or no internet): this is the last copy saved on this device */
  stale?: boolean;
  /** real end-of-day data from the daily snapshot that ships with the site */
  snapshot?: boolean;
  /** e.g. "15-min delayed", "End of day", "Real-time (IEX)" */
  delay?: string;
  /** providers that were tried and failed, with reasons */
  attempts?: { provider: string; error: string }[];
}

export interface Sourced<T> { data: T; meta: Meta }
