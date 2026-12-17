import { describe, it, expect } from 'vitest';
import { bondPrice, bondYield, bondRisk, priceChangeEstimate, accruedInterest, days30360, curveShape } from '..';

describe('bond pricing', () => {
  it('prices at par when coupon equals yield', () => {
    expect(bondPrice({ face: 100, couponRate: 0.06, years: 10, freq: 2 }, 0.06).clean).toBeCloseTo(100, 8);
  });
  // Classic textbook: 5y annual 10% coupon bond yielding 10% → Macaulay duration 4.1699 years
  it('computes Macaulay duration from the textbook example', () => {
    const r = bondRisk({ face: 100, couponRate: 0.1, years: 5, freq: 1 }, 0.1);
    expect(r.macaulay).toBeCloseTo(4.1699, 4);
    expect(r.modified).toBeCloseTo(4.1699 / 1.1, 4);
  });
  // Fabozzi: 9% 20-year semi-annual bond at 6% yield → price 134.6722, modified duration 10.66
  it('matches Fabozzi price/duration example', () => {
    const b = { face: 100, couponRate: 0.09, years: 20, freq: 2 };
    const r = bondRisk(b, 0.06);
    expect(r.clean).toBeCloseTo(134.6722, 3);
    expect(r.modified).toBeCloseTo(10.66, 2);
  });
  it('round-trips price ↔ yield', () => {
    const b = { face: 100, couponRate: 0.045, years: 7.3, freq: 2 };
    const p = bondPrice(b, 0.052).clean;
    expect(bondYield(b, p)).toBeCloseTo(0.052, 8);
  });
  it('duration+convexity predicts price changes closely', () => {
    const b = { face: 100, couponRate: 0.05, years: 15, freq: 2 };
    const r = bondRisk(b, 0.05);
    const dy = 0.01;
    const actual = bondPrice(b, 0.06).dirty / r.dirty - 1;
    const est = priceChangeEstimate(r, dy).totalPct;
    expect(Math.abs(actual - est)).toBeLessThan(0.0005);
    // DV01 ≈ numerical price change for 1bp
    const fd = (bondPrice(b, 0.0499).dirty - bondPrice(b, 0.0501).dirty) / 2;
    expect(r.dv01).toBeCloseTo(fd, 5);
  });
  it('zero-coupon duration equals maturity', () => {
    expect(bondRisk({ face: 100, couponRate: 0, years: 7, freq: 2 }, 0.04).macaulay).toBeCloseTo(7, 8);
  });
});

describe('day counts and accrued interest', () => {
  it('30/360 counts months as 30 days', () => {
    expect(days30360(new Date(Date.UTC(2024, 0, 31)), new Date(Date.UTC(2024, 2, 1)))).toBe(31);
    expect(days30360(new Date(Date.UTC(2024, 0, 15)), new Date(Date.UTC(2024, 6, 15)))).toBe(180);
  });
  it('ACT/ACT accrued for a semi-annual Treasury', () => {
    // 4% coupon, maturity 15 Nov 2030, settle 15 Feb 2025: previous coupon 15 Nov 2024 (92 days), period 181 days
    const a = accruedInterest(100, 0.04, 2, new Date(Date.UTC(2025, 1, 15)), new Date(Date.UTC(2030, 10, 15)));
    expect(a.daysAccrued).toBe(92);
    expect(a.daysInPeriod).toBe(181);
    expect(a.accrued).toBeCloseTo(2 * 92 / 181, 8);
  });
});

describe('yield curve shape', () => {
  it('detects inversion', () => {
    expect(curveShape(5.4, 4.9, 4.2).shape).toBe('inverted');
    expect(curveShape(4.0, 4.6, 4.2).shape).toBe('humped');
    expect(curveShape(3.0, 3.5, 4.5).shape).toBe('normal');
    expect(curveShape(4.0, 4.0, 3.5).shape).toBe('inverted');
  });
});
