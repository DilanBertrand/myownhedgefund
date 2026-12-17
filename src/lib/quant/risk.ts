/**
 * RISK & PERFORMANCE METRICS
 * Inputs are periodic (usually daily) simple returns as fractions (0.01 = +1%).
 * `periodsPerYear` annualises: 252 trading days for stocks, 365 for crypto.
 */
import { mean, stdev, covariance, variance, percentile } from './stats';
import { normInv, normPdf } from './normal';

/** Compound annual growth rate from a return series. */
export function annualizedReturn(returns: number[], periodsPerYear = 252): number {
  if (!returns.length) return NaN;
  const growth = returns.reduce((g, r) => g * (1 + r), 1);
  return growth ** (periodsPerYear / returns.length) - 1;
}

/** Volatility scaled to a year: daily stdev × √252. */
export const annualizedVol = (returns: number[], periodsPerYear = 252) => stdev(returns) * Math.sqrt(periodsPerYear);

/**
 * Sharpe ratio: return earned per unit of total risk, above the risk-free rate.
 * (annual return − risk-free) / annual volatility. >1 is good, >2 is excellent.
 */
export function sharpe(returns: number[], rf = 0, periodsPerYear = 252): number {
  const excess = returns.map((r) => r - rf / periodsPerYear);
  return (mean(excess) * periodsPerYear) / (stdev(excess) * Math.sqrt(periodsPerYear));
}

/**
 * Sortino ratio: like Sharpe but only "bad" (downside) volatility counts as risk.
 * Downside deviation = √(mean of squared negative excess returns).
 */
export function sortino(returns: number[], rf = 0, periodsPerYear = 252): number {
  const excess = returns.map((r) => r - rf / periodsPerYear);
  const downside = Math.sqrt(mean(excess.map((r) => Math.min(r, 0) ** 2)));
  return (mean(excess) * periodsPerYear) / (downside * Math.sqrt(periodsPerYear));
}

/** Turn returns into a growth-of-$1 curve. */
export function equityCurve(returns: number[], start = 1): number[] {
  const out = [start];
  for (const r of returns) out.push(out[out.length - 1] * (1 + r));
  return out;
}

/**
 * Maximum drawdown: the worst peak-to-trough fall, as a negative fraction.
 * −0.35 means at some point you were 35% below your previous high.
 */
export function maxDrawdown(values: number[]): { maxDD: number; peakIdx: number; troughIdx: number; series: number[] } {
  let peak = values[0], peakIdx = 0, maxDD = 0, mPeak = 0, mTrough = 0;
  const series: number[] = [];
  values.forEach((v, i) => {
    if (v > peak) { peak = v; peakIdx = i; }
    const dd = v / peak - 1;
    series.push(dd);
    if (dd < maxDD) { maxDD = dd; mPeak = peakIdx; mTrough = i; }
  });
  return { maxDD, peakIdx: mPeak, troughIdx: mTrough, series };
}

/**
 * Beta: how much an asset moves when the market moves 1%.
 * beta = cov(asset, market) / var(market). 1 = moves with the market, 2 = twice as much.
 */
export const beta = (asset: number[], market: number[]) => {
  const n = Math.min(asset.length, market.length);
  return covariance(asset.slice(-n), market.slice(-n)) / variance(market.slice(-n));
};

/**
 * Value at Risk (historical): the loss you'd exceed only (1 − confidence) of the time,
 * based on what actually happened. Returned as a POSITIVE loss fraction.
 * 95% 1-day VaR of 0.02 = "on 1 day in 20, expect to lose more than 2%".
 */
export function historicalVaR(returns: number[], confidence = 0.95): number {
  return -percentile(returns, 1 - confidence);
}

/** Conditional VaR / Expected Shortfall: the AVERAGE loss on those worst days. */
export function historicalCVaR(returns: number[], confidence = 0.95): number {
  const cutoff = percentile(returns, 1 - confidence);
  const tail = returns.filter((r) => r <= cutoff);
  return -mean(tail);
}

/**
 * Parametric (variance-covariance) VaR: assumes returns are bell-shaped.
 * VaR = −(μ + z·σ), with z = normInv(1 − confidence) (≈ −1.645 at 95%).
 */
export function parametricVaR(returns: number[], confidence = 0.95, horizonDays = 1): number {
  const mu = mean(returns) * horizonDays, sd = stdev(returns) * Math.sqrt(horizonDays);
  return -(mu + normInv(1 - confidence) * sd);
}

/** Parametric CVaR for a normal distribution: −μ + σ·φ(z)/(1 − c). */
export function parametricCVaR(returns: number[], confidence = 0.95, horizonDays = 1): number {
  const mu = mean(returns) * horizonDays, sd = stdev(returns) * Math.sqrt(horizonDays);
  const z = normInv(1 - confidence);
  return -mu + (sd * normPdf(z)) / (1 - confidence);
}

/* ---------------- Stress tests ---------------- */

export type AssetClass = 'equity' | 'crypto' | 'bond' | 'cash' | 'commodity' | 'fx' | 'other';

export interface StressScenario {
  id: string; name: string; description: string;
  /** shock to apply by asset class, as a fraction (−0.2 = −20%) */
  shocks: Partial<Record<AssetClass, number>>;
  /** parallel move in interest rates in decimal (0.01 = +100bp); applied to bonds via duration */
  rateShock?: number;
  /** if true, equities are scaled by each holding's beta */
  useBeta?: boolean;
}

export const STRESS_SCENARIOS: StressScenario[] = [
  { id: 'rates_up_100', name: 'Rates +100bp', description: 'Interest rates rise 1 percentage point across the curve. Bonds fall by roughly duration × 1%; growth stocks usually dip too.',
    shocks: { equity: -0.05 }, rateShock: 0.01, useBeta: true },
  { id: 'rates_down_100', name: 'Rates −100bp', description: 'Rates fall 1 point (e.g. central bank cuts). Bond prices rise.',
    shocks: { equity: 0.03 }, rateShock: -0.01, useBeta: true },
  { id: 'equities_-20', name: 'Equities −20%', description: 'A bear-market drop in stocks. Each stock moves by −20% × its beta. Bonds often rally a little.',
    shocks: { equity: -0.2, crypto: -0.35, commodity: -0.1 }, rateShock: -0.005, useBeta: true },
  { id: 'gfc_2008', name: '2008-style crisis', description: 'Approximate Sep 2008–Mar 2009: stocks −45%, commodities −50%, Treasuries rallied as rates fell.',
    shocks: { equity: -0.45, commodity: -0.5, crypto: -0.6, fx: 0.05 }, rateShock: -0.015, useBeta: true },
  { id: 'covid_2020', name: 'Covid crash (Feb–Mar 2020)', description: 'Stocks −34% in a month, oil collapsed, Bitcoin −50% in two days, rates fell sharply.',
    shocks: { equity: -0.34, commodity: -0.4, crypto: -0.5 }, rateShock: -0.012, useBeta: true },
  { id: 'inflation_2022', name: '2022 inflation shock', description: 'Stocks AND bonds fell together as rates rose ~+250bp; crypto −65%; commodities up.',
    shocks: { equity: -0.2, crypto: -0.65, commodity: 0.15 }, rateShock: 0.025, useBeta: true },
  { id: 'crypto_winter', name: 'Crypto −60%', description: 'A crypto-only crash with little effect on other assets.',
    shocks: { crypto: -0.6 } },
];

export interface StressHolding { value: number; assetClass: AssetClass; beta?: number; duration?: number }

/** Apply a stress scenario to holdings → P&L per holding and in total. */
export function applyStress(holdings: StressHolding[], sc: StressScenario) {
  const perHolding = holdings.map((h) => {
    let pct = sc.shocks[h.assetClass] ?? 0;
    if (h.assetClass === 'equity' && sc.useBeta) pct = (sc.shocks.equity ?? 0) * (h.beta ?? 1);
    if (h.assetClass === 'bond' && sc.rateShock) pct += -(h.duration ?? 6) * sc.rateShock;
    return { pct, pnl: h.value * pct };
  });
  const total = perHolding.reduce((s, x) => s + x.pnl, 0);
  const value = holdings.reduce((s, h) => s + h.value, 0);
  return { perHolding, total, totalPct: total / value };
}
