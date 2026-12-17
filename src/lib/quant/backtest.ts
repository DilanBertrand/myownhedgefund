/**
 * BACKTESTER
 *
 * Replays a trading rule over historical prices to see how it WOULD have done.
 * Important honesty rules built in:
 *  - Signals are computed on a day's close and traded on the NEXT day's
 *    return, so the strategy never "sees the future" (no look-ahead bias).
 *  - Each change in position pays a cost (commission + slippage, in bps).
 * Past performance does not guarantee future results.
 */
import { sma, rsi, roc } from './indicators';
import { annualizedReturn, annualizedVol, sharpe, sortino, maxDrawdown } from './risk';
import { mean } from './stats';

export type StrategySpec =
  | { type: 'buy_hold' }
  | { type: 'sma_cross'; fast: number; slow: number }
  | { type: 'rsi'; period: number; buyBelow: number; sellAbove: number }
  | { type: 'momentum'; lookback: number; threshold: number }
  | { type: 'rebalance'; weights: number[]; everyDays: number };

export interface BacktestInput {
  dates: string[];
  /** one price series (single-asset strategies) or several (rebalancing) */
  prices: number[][];
  strategy: StrategySpec;
  /** cost per unit of turnover, in basis points (10 bps = 0.10%) */
  costBps?: number;
  periodsPerYear?: number;
  rf?: number;
}

export interface BacktestStats {
  totalReturn: number; cagr: number; vol: number; sharpe: number; sortino: number; maxDD: number;
  trades: number; winRate: number; exposure: number; bestDay: number; worstDay: number;
}

export interface BacktestResult {
  dates: string[];
  equity: number[];
  benchmark: number[];
  position: number[];
  drawdown: number[];
  stats: BacktestStats;
  benchStats: BacktestStats;
  trades: { date: string; action: 'BUY' | 'SELL' | 'REBAL'; price: number }[];
}

/** Desired exposure (0 = cash, 1 = fully invested) after each day's close. */
function targetPositions(closes: number[], s: StrategySpec): number[] {
  const n = closes.length;
  if (s.type === 'buy_hold') return new Array(n).fill(1);
  if (s.type === 'sma_cross') {
    // Hold when the fast average is above the slow one (an uptrend).
    const f = sma(closes, s.fast), sl = sma(closes, s.slow);
    return closes.map((_, i) => (Number.isNaN(sl[i]) ? 0 : f[i] > sl[i] ? 1 : 0));
  }
  if (s.type === 'rsi') {
    // Mean reversion: buy when RSI is low (oversold), sell when high (overbought).
    const r = rsi(closes, s.period);
    const pos: number[] = [];
    let cur = 0;
    for (let i = 0; i < n; i++) {
      if (r[i] < s.buyBelow) cur = 1; else if (r[i] > s.sellAbove) cur = 0;
      pos.push(cur);
    }
    return pos;
  }
  if (s.type === 'momentum') {
    // Hold when the price is up more than `threshold` over the lookback window.
    const m = roc(closes, s.lookback);
    return m.map((x) => (Number.isNaN(x) ? 0 : x > s.threshold ? 1 : 0));
  }
  return new Array(n).fill(1);
}

export function computeStats(returns: number[], positions: number[] | null, ppy: number, rf: number, trades: number, wins: number[]): BacktestStats {
  const eq = returns.reduce((acc, r) => { acc.push(acc[acc.length - 1] * (1 + r)); return acc; }, [1]);
  return {
    totalReturn: eq[eq.length - 1] - 1,
    cagr: annualizedReturn(returns, ppy),
    vol: annualizedVol(returns, ppy),
    sharpe: sharpe(returns, rf, ppy),
    sortino: sortino(returns, rf, ppy),
    maxDD: maxDrawdown(eq).maxDD,
    trades,
    winRate: wins.length ? wins.filter((w) => w > 0).length / wins.length : NaN,
    exposure: positions ? mean(positions) : 1,
    bestDay: Math.max(...returns),
    worstDay: Math.min(...returns),
  };
}

export function runBacktest(inp: BacktestInput): BacktestResult {
  const ppy = inp.periodsPerYear ?? 252;
  const rf = inp.rf ?? 0;
  const cost = (inp.costBps ?? 5) / 10_000;
  const n = inp.dates.length;
  const trades: BacktestResult['trades'] = [];

  if (inp.strategy.type === 'rebalance') {
    // Multi-asset: hold target weights, letting them drift, and reset every N days.
    const { weights, everyDays } = inp.strategy;
    const k = inp.prices.length;
    let w = [...weights];
    const rets: number[] = [];
    const benchRets: number[] = [];
    for (let i = 1; i < n; i++) {
      const ar = inp.prices.map((p) => p[i] / p[i - 1] - 1);
      const r = w.reduce((s, wi, j) => s + wi * ar[j], 0);
      // weights drift with performance
      w = w.map((wi, j) => (wi * (1 + ar[j])) / (1 + r));
      let c = 0;
      if (i % everyDays === 0) {
        c = w.reduce((s, wi, j) => s + Math.abs(wi - weights[j]), 0) * cost;
        w = [...weights];
        trades.push({ date: inp.dates[i], action: 'REBAL', price: NaN });
      }
      rets.push(r - c);
      // Benchmark: the same assets bought in equal amounts on day one and never touched.
      const bh = (i: number) => inp.prices.reduce((s, p) => s + p[i] / p[0], 0) / k;
      benchRets.push(bh(i) / bh(i - 1) - 1);
    }
    const equity = [1];
    rets.forEach((r) => equity.push(equity[equity.length - 1] * (1 + r)));
    const bench = [1];
    benchRets.forEach((r) => bench.push(bench[bench.length - 1] * (1 + r)));
    return {
      dates: inp.dates, equity, benchmark: bench, position: new Array(n).fill(1), drawdown: maxDrawdown(equity).series,
      stats: computeStats(rets, null, ppy, rf, trades.length, []),
      benchStats: computeStats(benchRets, null, ppy, rf, 0, []),
      trades,
    };
  }

  const closes = inp.prices[0];
  const target = targetPositions(closes, inp.strategy);
  const rets: number[] = [];
  const bench: number[] = [];
  const held: number[] = [];
  const tradeReturns: number[] = [];
  let entry = NaN;
  let prevPos = 0;
  for (let i = 1; i < n; i++) {
    const pos = target[i - 1]; // decided at yesterday's close → earns today's return
    const mkt = closes[i] / closes[i - 1] - 1;
    const turnover = Math.abs(pos - prevPos);
    if (turnover > 0) {
      if (pos > prevPos) { trades.push({ date: inp.dates[i - 1], action: 'BUY', price: closes[i - 1] }); entry = closes[i - 1]; }
      else { trades.push({ date: inp.dates[i - 1], action: 'SELL', price: closes[i - 1] }); if (Number.isFinite(entry)) tradeReturns.push(closes[i - 1] / entry - 1); entry = NaN; }
    }
    rets.push(pos * mkt - turnover * cost);
    bench.push(mkt);
    held.push(pos);
    prevPos = pos;
  }
  if (prevPos > 0 && Number.isFinite(entry)) tradeReturns.push(closes[n - 1] / entry - 1);
  const equity = [1];
  rets.forEach((r) => equity.push(equity[equity.length - 1] * (1 + r)));
  const benchmark = [1];
  bench.forEach((r) => benchmark.push(benchmark[benchmark.length - 1] * (1 + r)));
  return {
    dates: inp.dates, equity, benchmark, position: [0, ...held], drawdown: maxDrawdown(equity).series,
    stats: computeStats(rets, held, ppy, rf, trades.length, tradeReturns),
    benchStats: computeStats(bench, null, ppy, rf, 1, []),
    trades,
  };
}

/** A plain-English verdict comparing the strategy to simply buying and holding. */
export function backtestVerdict(r: BacktestResult, name: string): string[] {
  const s = r.stats, b = r.benchStats;
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const lines: string[] = [];
  const beat = s.totalReturn > b.totalReturn;
  lines.push(`${name} returned ${pct(s.totalReturn)} in total (${pct(s.cagr)} a year) versus ${pct(b.totalReturn)} (${pct(b.cagr)} a year) for the benchmark — it ${beat ? 'BEAT' : 'LAGGED'} the benchmark by ${pct(Math.abs(s.totalReturn - b.totalReturn))}.`);
  const riskier = s.vol > b.vol;
  lines.push(`Its volatility was ${pct(s.vol)} vs ${pct(b.vol)}: ${riskier ? 'a bumpier ride' : 'a smoother ride'}. The worst fall from a peak was ${pct(s.maxDD)} vs ${pct(b.maxDD)}.`);
  if (Number.isFinite(s.sharpe) && Number.isFinite(b.sharpe)) {
    lines.push(s.sharpe > b.sharpe
      ? `Risk-adjusted (Sharpe ${s.sharpe.toFixed(2)} vs ${b.sharpe.toFixed(2)}), the strategy earned MORE per unit of risk.`
      : `Risk-adjusted (Sharpe ${s.sharpe.toFixed(2)} vs ${b.sharpe.toFixed(2)}), it earned LESS per unit of risk than just holding.`);
  }
  if (s.exposure < 0.95) lines.push(`It was invested only ${pct(s.exposure)} of the time; time in cash usually reduces both drawdowns and returns in rising markets.`);
  if (s.trades > 0) lines.push(`It traded ${s.trades} times${Number.isFinite(s.winRate) ? `, and ${pct(s.winRate)} of round trips made money` : ''}. More trades = more costs; small edges often disappear after costs.`);
  lines.push('Caution: rules tuned on past data often look better than they will perform in the future ("overfitting"). Test several periods and assets before trusting a result.');
  return lines;
}
