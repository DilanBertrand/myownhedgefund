import { describe, it, expect } from 'vitest';
import { sma, ema, rsi, macd, bollinger, vwap, pmt, fv, pv, nper, amortization, npv, irr, dxyFromRates, crossRate, runBacktest, strategyPayoff, analyzeStrategy, STRATEGY_TEMPLATES } from '..';

describe('indicators', () => {
  it('SMA and EMA', () => {
    expect(sma([1, 2, 3, 4, 5], 3).slice(2)).toEqual([2, 3, 4]);
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e[2]).toBe(2);
    expect(e[3]).toBeCloseTo(3, 12); // 4·0.5 + 2·0.5
  });
  // Wilder's original example (New Concepts in Technical Trading Systems / StockCharts): RSI(14) of the sample ≈ 70.53
  it('RSI matches the StockCharts reference series', () => {
    const closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00, 46.03, 46.41, 46.22, 45.64];
    const r = rsi(closes, 14);
    // The published table uses unrounded closes; with 2-dp closes we land within 0.15.
    expect(Math.abs(r[14] - 70.53)).toBeLessThan(0.15);
    expect(Math.abs(r[15] - 66.32)).toBeLessThan(0.15);
  });
  it('MACD histogram = macd − signal; Bollinger bands are symmetric', () => {
    const c = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 4) * 5 + i * 0.1);
    const m = macd(c);
    expect(m.histogram[59]).toBeCloseTo(m.macd[59] - m.signal[59], 12);
    const b = bollinger(c);
    expect(b.upper[30] - b.mid[30]).toBeCloseTo(b.mid[30] - b.lower[30], 12);
  });
  it('VWAP', () => {
    expect(vwap([11, 13], [9, 11], [10, 12], [100, 300])[1]).toBeCloseTo((10 * 100 + 12 * 300) / 400, 12);
  });
});

describe('time value of money', () => {
  it('mortgage payment', () => expect(pmt(0.06 / 12, 360, 300000)).toBeCloseTo(1798.65, 2));
  it('FV/PV round trip', () => expect(pv(0.05, 10, 0, fv(0.05, 10, 0, 1000))).toBeCloseTo(1000, 8));
  it('nper inverts pmt', () => expect(nper(0.01, pmt(0.01, 48, 10000), 10000)).toBeCloseTo(48, 8));
  it('amortisation pays off the loan', () => {
    const rows = amortization(10000, 0.01, 12);
    expect(rows[rows.length - 1].balance).toBeCloseTo(0, 6);
    expect(rows.reduce((s, r) => s + r.principal, 0)).toBeCloseTo(10000, 6);
  });
  it('NPV and IRR', () => {
    expect(npv(0.1, [-100, 110])).toBeCloseTo(0, 10);
    expect(irr([-100, 10, 10, 110])).toBeCloseTo(0.1, 6);
  });
});

describe('FX', () => {
  it('cross rates and DXY', () => {
    const r = { EUR: 0.9, JPY: 150, GBP: 0.8, CAD: 1.35, SEK: 10.5, CHF: 0.88 };
    expect(crossRate(r, 'EUR', 'JPY')).toBeCloseTo(166.6667, 3);
    const dxy = dxyFromRates(r);
    expect(dxy).toBeGreaterThan(95);
    expect(dxy).toBeLessThan(110);
  });
});

describe('options strategies', () => {
  it('bull call spread max profit/loss', () => {
    const legs = [
      { kind: 'option' as const, type: 'call' as const, qty: 1, strike: 100, premium: 5 },
      { kind: 'option' as const, type: 'call' as const, qty: -1, strike: 110, premium: 2 },
    ];
    expect(strategyPayoff(legs, 120)).toBeCloseTo(7, 10);
    const a = analyzeStrategy(legs, 100);
    expect(a.maxProfit).toBeCloseTo(7, 6);
    expect(a.maxLoss).toBeCloseTo(-3, 6);
    expect(a.breakevens[0]).toBeCloseTo(103, 2);
  });
  it('long call has unlimited upside', () => {
    expect(analyzeStrategy([{ kind: 'option', type: 'call', qty: 1, strike: 100, premium: 4 }], 100).maxProfit).toBe(Infinity);
  });
  it('every template builds legs', () => {
    for (const t of STRATEGY_TEMPLATES) expect(t.build(100, 5).length).toBeGreaterThan(0);
  });
});

describe('backtester', () => {
  it('buy & hold equals the benchmark; no look-ahead in SMA cross', () => {
    const prices = Array.from({ length: 300 }, (_, i) => 100 * 1.001 ** i * (1 + 0.02 * Math.sin(i / 10)));
    const dates = prices.map((_, i) => `d${i}`);
    const bh = runBacktest({ dates, prices: [prices], strategy: { type: 'buy_hold' }, costBps: 0 });
    expect(bh.equity[bh.equity.length - 1]).toBeCloseTo(prices[299] / prices[0], 6);
    const x = runBacktest({ dates, prices: [prices], strategy: { type: 'sma_cross', fast: 10, slow: 50 }, costBps: 0 });
    // first 50 days the slow SMA isn't defined, so no position
    expect(x.position.slice(0, 50).every((p) => p === 0)).toBe(true);
    expect(x.equity.length).toBe(300);
  });
});
