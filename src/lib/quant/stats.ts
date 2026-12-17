/**
 * Basic statistics used everywhere in risk and performance analysis.
 * All functions are pure: same input → same output, no side effects.
 */

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Average value. */
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : NaN);

/**
 * Variance: the average squared distance from the mean.
 * `sample = true` divides by (n - 1) — the standard choice when estimating
 * from historical data, because a sample slightly underestimates spread.
 */
export function variance(xs: number[], sample = true): number {
  const n = xs.length;
  if (n < 2) return NaN;
  const m = mean(xs);
  const ss = xs.reduce((a, x) => a + (x - m) ** 2, 0);
  return ss / (sample ? n - 1 : n);
}

/** Standard deviation = square root of variance. In finance this is "volatility". */
export const stdev = (xs: number[], sample = true) => Math.sqrt(variance(xs, sample));

/** How two series move together (positive = same direction). */
export function covariance(xs: number[], ys: number[], sample = true): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return NaN;
  const mx = mean(xs.slice(0, n)), my = mean(ys.slice(0, n));
  let s = 0;
  for (let i = 0; i < n; i++) s += (xs[i] - mx) * (ys[i] - my);
  return s / (sample ? n - 1 : n);
}

/**
 * Correlation: covariance scaled to between -1 and +1.
 * +1 = move perfectly together, 0 = unrelated, -1 = move exactly opposite.
 */
export function correlation(xs: number[], ys: number[]): number {
  const c = covariance(xs, ys);
  const n = Math.min(xs.length, ys.length);
  return c / (stdev(xs.slice(0, n)) * stdev(ys.slice(0, n)));
}

/**
 * Simple returns: how much the price changed from one period to the next, in %.
 * [100, 110, 99] → [0.10, -0.10]
 */
export function simpleReturns(prices: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < prices.length; i++) r.push(prices[i] / prices[i - 1] - 1);
  return r;
}

/** Log returns: ln(Pt / Pt-1). They add up nicely over time, so models prefer them. */
export function logReturns(prices: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < prices.length; i++) r.push(Math.log(prices[i] / prices[i - 1]));
  return r;
}

/**
 * Percentile using linear interpolation between sorted points (Excel PERCENTILE.INC).
 * p = 0.05 → the value below which 5% of observations fall.
 */
export function percentile(xs: number[], p: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const idx = (s.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

/** Ordinary least-squares line y = alpha + beta·x. Beta is the slope. */
export function linearRegression(xs: number[], ys: number[]): { alpha: number; beta: number; r2: number } {
  const beta = covariance(xs, ys) / variance(xs);
  const alpha = mean(ys) - beta * mean(xs);
  const r = correlation(xs, ys);
  return { alpha, beta, r2: r * r };
}

/** Build a correlation matrix for several return series. */
export function correlationMatrix(series: number[][]): number[][] {
  return series.map((a) => series.map((b) => correlation(a, b)));
}

/** Build a covariance matrix for several return series. */
export function covarianceMatrix(series: number[][]): number[][] {
  return series.map((a) => series.map((b) => covariance(a, b)));
}

/** Round to n decimals (for display / tests). */
export const round = (x: number, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

/** Clamp x into [lo, hi]. */
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
