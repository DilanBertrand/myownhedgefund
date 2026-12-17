import { describe, it, expect } from 'vitest';
import { maxDrawdown, historicalVaR, historicalCVaR, parametricVaR, beta, sharpe, annualizedReturn, applyStress, STRESS_SCENARIOS, efficientFrontier, riskContributions, invert, projectSimplex, mean, stdev, correlation, percentile } from '..';

describe('statistics', () => {
  it('basic stats', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9], false)).toBe(2);
    expect(correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 12);
    expect(percentile([1, 2, 3, 4, 5], 0.25)).toBe(2);
  });
});

describe('risk metrics', () => {
  it('max drawdown', () => {
    const r = maxDrawdown([100, 120, 90, 110, 60, 130]);
    expect(r.maxDD).toBeCloseTo(-0.5, 12);
    expect(r.peakIdx).toBe(1);
    expect(r.troughIdx).toBe(4);
  });
  it('historical VaR/CVaR', () => {
    const rets = Array.from({ length: 100 }, (_, i) => (i - 50) / 1000); // −5% … +4.9%
    expect(historicalVaR(rets, 0.95)).toBeCloseTo(0.04505, 5);
    expect(historicalCVaR(rets, 0.95)).toBeGreaterThan(historicalVaR(rets, 0.95));
  });
  it('parametric VaR = −(μ − 1.645σ)', () => {
    const rets = [0.01, -0.02, 0.015, -0.005, 0.0, 0.02, -0.01];
    expect(parametricVaR(rets, 0.95)).toBeCloseTo(-(mean(rets) - 1.6448536 * stdev(rets)), 6);
  });
  it('beta of a 2× levered series is 2', () => {
    const m = [0.01, -0.02, 0.03, 0.005, -0.01];
    expect(beta(m.map((x) => 2 * x), m)).toBeCloseTo(2, 10);
  });
  it('annualised return and Sharpe', () => {
    expect(annualizedReturn(new Array(252).fill(0.001), 252)).toBeCloseTo(1.001 ** 252 - 1, 10);
    expect(sharpe([0.01, 0.02, 0.0, 0.01], 0, 252)).toBeGreaterThan(0);
  });
  it('stress test applies beta and duration', () => {
    const sc = STRESS_SCENARIOS.find((s) => s.id === 'rates_up_100')!;
    const r = applyStress([{ value: 100, assetClass: 'bond', duration: 7 }, { value: 100, assetClass: 'equity', beta: 2 }], sc);
    expect(r.perHolding[0].pct).toBeCloseTo(-0.07, 10);
    expect(r.perHolding[1].pct).toBeCloseTo(-0.1, 10);
  });
});

describe('portfolio optimisation', () => {
  it('matrix inverse', () => {
    const inv = invert([[4, 7], [2, 6]]);
    expect(inv[0][0]).toBeCloseTo(0.6, 10);
    expect(inv[1][0]).toBeCloseTo(-0.2, 10);
  });
  it('simplex projection sums to one', () => {
    const w = projectSimplex([0.5, 0.9, -0.3]);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(Math.min(...w)).toBeGreaterThanOrEqual(0);
  });
  it('min-variance of two uncorrelated assets matches the analytic answer', () => {
    // σ1 = 10%, σ2 = 20%, ρ = 0 → w1 = σ2² / (σ1² + σ2²) = 0.8
    const cov = [[0.01, 0], [0, 0.04]];
    const { minVar } = efficientFrontier([0.05, 0.08], cov, 0, 20);
    expect(minVar.weights[0]).toBeCloseTo(0.8, 2);
    expect(riskContributions([0.5, 0.5], cov).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });
});
