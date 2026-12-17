/**
 * Technical indicators. Each returns an array aligned with the input
 * (same length), using NaN where there isn't enough history yet.
 *
 * These are "rules of thumb" traders use to describe trend and momentum.
 * They do not predict the future — they summarise the recent past.
 */

/** Simple Moving Average: the plain average of the last `n` closes. Smooths out noise. */
export function sma(values: number[], n: number): number[] {
  const out = new Array(values.length).fill(NaN);
  let s = 0;
  for (let i = 0; i < values.length; i++) {
    s += values[i];
    if (i >= n) s -= values[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

/**
 * Exponential Moving Average: like SMA but recent prices count more.
 * Weight k = 2 / (n + 1). Each step: EMA = price·k + previousEMA·(1 − k).
 * Seeded with the SMA of the first n values (standard convention).
 */
export function ema(values: number[], n: number): number[] {
  const out = new Array(values.length).fill(NaN);
  const k = 2 / (n + 1);
  let prev = NaN;
  let start = -1;
  // find first index with n valid (non-NaN) values in a row
  let count = 0, s = 0;
  for (let i = 0; i < values.length; i++) {
    if (Number.isNaN(values[i])) { count = 0; s = 0; continue; }
    count++; s += values[i];
    if (count === n) { start = i; prev = s / n; out[i] = prev; break; }
  }
  if (start < 0) return out;
  for (let i = start + 1; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/**
 * Relative Strength Index (Wilder, 14 periods by default), from 0 to 100.
 * Compares the size of recent up-moves vs down-moves.
 * Above 70 = "overbought" (rose fast), below 30 = "oversold" (fell fast).
 */
export function rsi(closes: number[], n = 14): number[] {
  const out = new Array(closes.length).fill(NaN);
  if (closes.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  let avgG = gain / n, avgL = loss / n;
  out[n] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    // Wilder's smoothing: new average = (old average × (n−1) + today) / n
    avgG = (avgG * (n - 1) + Math.max(d, 0)) / n;
    avgL = (avgL * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

/**
 * MACD (Moving Average Convergence Divergence).
 *  macd line   = EMA(12) − EMA(26)   → positive when short-term trend is above long-term
 *  signal line = EMA(9) of the MACD line
 *  histogram   = macd − signal       → crossing zero is a common buy/sell trigger
 */
export function macd(closes: number[], fast = 12, slow = 26, signal = 9) {
  const ef = ema(closes, fast), es = ema(closes, slow);
  const line = closes.map((_, i) => ef[i] - es[i]);
  const sig = ema(line, signal);
  const hist = line.map((v, i) => v - sig[i]);
  return { macd: line, signal: sig, histogram: hist };
}

/**
 * Bollinger Bands: a moving average ± k standard deviations (default 20, 2).
 * Price near the upper band = stretched high vs. its recent range; bands widen when volatile.
 */
export function bollinger(closes: number[], n = 20, k = 2) {
  const mid = sma(closes, n);
  const upper = new Array(closes.length).fill(NaN);
  const lower = new Array(closes.length).fill(NaN);
  for (let i = n - 1; i < closes.length; i++) {
    const win = closes.slice(i - n + 1, i + 1);
    const m = mid[i];
    // Bollinger uses the population standard deviation (divide by n).
    const sd = Math.sqrt(win.reduce((a, x) => a + (x - m) ** 2, 0) / n);
    upper[i] = m + k * sd;
    lower[i] = m - k * sd;
  }
  return { mid, upper, lower };
}

/**
 * VWAP (Volume-Weighted Average Price), cumulative from the first bar.
 * Average price paid per share, weighting each bar by how much traded.
 * Typical price = (high + low + close) / 3.
 * Institutions compare their fills to VWAP to judge execution quality.
 */
export function vwap(high: number[], low: number[], close: number[], volume: number[]): number[] {
  let pv = 0, vol = 0;
  return close.map((c, i) => {
    const tp = (high[i] + low[i] + c) / 3;
    pv += tp * volume[i];
    vol += volume[i];
    return vol ? pv / vol : NaN;
  });
}

/** Rate of change over n periods (momentum), as a fraction. */
export function roc(closes: number[], n: number): number[] {
  return closes.map((c, i) => (i >= n ? c / closes[i - n] - 1 : NaN));
}
