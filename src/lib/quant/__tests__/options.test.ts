import { describe, it, expect } from 'vitest';
import { bsPrice, bsGreeks, binomialPrice, impliedVol, putCallParityGap, normCdf, normInv } from '..';

describe('normal distribution', () => {
  it('matches standard table values', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 12);
    expect(normCdf(1.96)).toBeCloseTo(0.9750021, 6);
    expect(normCdf(-1)).toBeCloseTo(0.1586553, 6);
    expect(normInv(0.95)).toBeCloseTo(1.6448536, 6);
    expect(normInv(0.01)).toBeCloseTo(-2.3263479, 6);
  });
});

describe('Black-Scholes', () => {
  // Hull, Options Futures & Other Derivatives, Example 15.6:
  // S=42, K=40, r=10%, σ=20%, T=0.5 → call 4.76, put 0.81
  it('reproduces Hull example 15.6', () => {
    const base = { S: 42, K: 40, r: 0.1, sigma: 0.2, T: 0.5 };
    expect(bsPrice({ ...base, type: 'call' })).toBeCloseTo(4.7594, 3);
    expect(bsPrice({ ...base, type: 'put' })).toBeCloseTo(0.8086, 3);
  });

  it('satisfies put-call parity (with dividends)', () => {
    const b = { S: 100, K: 95, r: 0.05, sigma: 0.3, T: 0.75, q: 0.02 };
    const c = bsPrice({ ...b, type: 'call' }), p = bsPrice({ ...b, type: 'put' });
    expect(putCallParityGap(c, p, b.S, b.K, b.T, b.r, b.q)).toBeCloseTo(0, 10);
  });

  // Hull Example: S=49, K=50, r=5%, σ=20%, T=0.3846 → delta 0.522, gamma 0.066, vega 12.1 (per 1.0), theta −4.31/yr
  it('computes Greeks matching Hull ch. 19', () => {
    const g = bsGreeks({ S: 49, K: 50, r: 0.05, sigma: 0.2, T: 0.3846, type: 'call' });
    expect(g.price).toBeCloseTo(2.40, 2);
    expect(g.delta).toBeCloseTo(0.522, 3);
    expect(g.gamma).toBeCloseTo(0.066, 3);
    expect(g.vega * 100).toBeCloseTo(12.1, 1);
    expect(g.theta * 365).toBeCloseTo(-4.31, 2);
    expect(g.rho * 100).toBeCloseTo(8.91, 2);
  });

  it('Greeks agree with finite differences', () => {
    const b = { S: 100, K: 105, r: 0.03, sigma: 0.25, T: 0.5, q: 0.01, type: 'put' as const };
    const g = bsGreeks(b);
    const h = 0.01;
    const dFD = (bsPrice({ ...b, S: b.S + h }) - bsPrice({ ...b, S: b.S - h })) / (2 * h);
    const gFD = (bsPrice({ ...b, S: b.S + h }) - 2 * bsPrice(b) + bsPrice({ ...b, S: b.S - h })) / (h * h);
    const vFD = (bsPrice({ ...b, sigma: b.sigma + 1e-4 }) - bsPrice({ ...b, sigma: b.sigma - 1e-4 })) / 2e-4 / 100;
    expect(g.delta).toBeCloseTo(dFD, 6);
    expect(g.gamma).toBeCloseTo(gFD, 4);
    expect(g.vega).toBeCloseTo(vFD, 6);
  });
});

describe('binomial tree', () => {
  it('converges to Black-Scholes for European options', () => {
    const b = { S: 42, K: 40, r: 0.1, sigma: 0.2, T: 0.5, type: 'call' as const };
    expect(binomialPrice({ ...b, steps: 1000 })).toBeCloseTo(bsPrice(b), 2);
  });
  // Hull Example 21.1: American put S=50, K=50, r=10%, σ=40%, T=5 months; 5-step tree → 4.49; converges ≈ 4.28
  it('prices an American put above its European value (early exercise premium)', () => {
    const b = { S: 50, K: 50, r: 0.1, sigma: 0.4, T: 5 / 12, type: 'put' as const };
    expect(binomialPrice({ ...b, steps: 5, american: true })).toBeCloseTo(4.49, 2);
    const am = binomialPrice({ ...b, steps: 2000, american: true });
    expect(am).toBeCloseTo(4.28, 1);
    expect(am).toBeGreaterThan(bsPrice(b));
  });
});

describe('implied volatility', () => {
  it('recovers the input volatility', () => {
    for (const sigma of [0.08, 0.2, 0.55, 1.2]) {
      const b = { S: 100, K: 110, r: 0.04, T: 0.4, type: 'call' as const };
      const p = bsPrice({ ...b, sigma });
      expect(impliedVol(p, b)).toBeCloseTo(sigma, 5);
    }
  });
  it('returns NaN for prices below intrinsic value', () => {
    expect(impliedVol(1, { S: 120, K: 100, r: 0, T: 0.5, type: 'call' })).toBeNaN();
  });
});
