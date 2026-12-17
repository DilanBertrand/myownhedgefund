import { describe, it, expect } from 'vitest';
import { runBacktest, efficientFrontier, riskContributions, portfolioStats, crossMatrix, amortization, effectiveAnnualRate, irr } from '..';

const dates = (n: number) => Array.from({ length: n }, (_, i) => `d${i}`);

describe('backtester (extra cases)', () => {
  it('a 50/50 mix rebalanced daily earns the average daily return', () => {
    const a = [100, 110, 99, 108.9], b = [100, 100, 100, 100];
    const r = runBacktest({ dates: dates(4), prices: [a, b], strategy: { type: 'rebalance', weights: [0.5, 0.5], everyDays: 1 }, costBps: 0 });
    // daily returns of A: +10%, −10%, +10% → mix: +5%, −5%, +5%
    expect(r.equity[3]).toBeCloseTo(1.05 * 0.95 * 1.05, 10);
    // buy & hold benchmark: half in A (now 1.089×), half in cash-like B
    expect(r.benchmark[3]).toBeCloseTo((1.089 + 1) / 2, 10);
  });
  it('trading costs reduce returns by turnover × cost', () => {
    const p = [100, 100, 100, 100, 100];
    const r = runBacktest({ dates: dates(5), prices: [p], strategy: { type: 'buy_hold' }, costBps: 10 });
    expect(r.equity[r.equity.length - 1]).toBeCloseTo(1 - 0.001, 10); // one buy at 10 bps
  });
  it('momentum stays in cash until the look-back window is full', () => {
    const p = Array.from({ length: 30 }, (_, i) => 100 + i);
    const r = runBacktest({ dates: dates(30), prices: [p], strategy: { type: 'momentum', lookback: 10, threshold: 0 }, costBps: 0 });
    expect(r.position.slice(0, 11).every((x) => x === 0)).toBe(true);
    expect(r.position[r.position.length - 1]).toBe(1);
  });
});

describe('portfolio optimisation (extra cases)', () => {
  // Two uncorrelated assets: tangency weights ∝ Σ⁻¹μ = [0.10/0.04, 0.05/0.01] = [2.5, 5] → [1/3, 2/3]
  it('max-Sharpe matches the analytic tangency portfolio', () => {
    const mu = [0.1, 0.05], cov = [[0.04, 0], [0, 0.01]];
    const { maxSharpe } = efficientFrontier(mu, cov, 0, 20);
    expect(maxSharpe.weights[0]).toBeCloseTo(1 / 3, 1);
    const exact = portfolioStats([1 / 3, 2 / 3], mu, cov, 0).sharpe;
    expect(maxSharpe.sharpe).toBeGreaterThan(exact - 1e-3);
  });
  it('risk contributions add up to 100%', () => {
    const cov = [[0.04, 0.006, 0.002], [0.006, 0.09, 0.01], [0.002, 0.01, 0.0225]];
    const rc = riskContributions([0.5, 0.3, 0.2], cov);
    expect(rc.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });
});

describe('fx and tvm (extra cases)', () => {
  it('cross matrix has ones on the diagonal and reciprocal pairs', () => {
    const m = crossMatrix({ EUR: 0.9, JPY: 150, GBP: 0.8 }, ['USD', 'EUR', 'JPY', 'GBP']);
    m.forEach((row, i) => expect(row[i]).toBeCloseTo(1, 12));
    expect(m[1][2] * m[2][1]).toBeCloseTo(1, 12);
    expect(m[1][2]).toBeCloseTo(150 / 0.9, 10); // EURJPY
  });
  it('extra payments shorten a loan', () => {
    const base = amortization(200000, 0.005, 360);
    const fast = amortization(200000, 0.005, 360, 200);
    expect(base.length).toBe(360);
    expect(fast.length).toBeLessThan(300);
    expect(fast[fast.length - 1].balance).toBeCloseTo(0, 6);
  });
  it('12% APR compounded monthly is 12.68% effective', () => expect(effectiveAnnualRate(0.12, 12)).toBeCloseTo(0.126825, 6));
  it('IRR of a bond-like stream equals its coupon rate', () => expect(irr([-1000, 50, 50, 50, 1050])).toBeCloseTo(0.05, 8));
});
