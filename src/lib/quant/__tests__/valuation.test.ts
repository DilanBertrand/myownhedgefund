import { describe, it, expect } from 'vitest';
import { capm, wacc, dcf, dcfSensitivity, gordonGrowth, twoStageDdm, median } from '..';

describe('cost of capital', () => {
  it('CAPM', () => expect(capm(0.04, 1.2, 0.05)).toBeCloseTo(0.10, 12));
  it('WACC', () => {
    // 60/40 E/D, re 10%, rd 6%, tax 25% → 0.6×10% + 0.4×6%×0.75 = 7.8%
    expect(wacc({ equity: 600, debt: 400, costOfEquity: 0.1, costOfDebt: 0.06, taxRate: 0.25 })).toBeCloseTo(0.078, 12);
  });
});

describe('DCF', () => {
  const inp = { revenue: 1000, growth: [0.1, 0.1, 0.1, 0.1, 0.1], ebitMargin: 0.2, taxRate: 0.25, daPct: 0.05, capexPct: 0.05, nwcPct: 0, wacc: 0.1, terminalGrowth: 0.02, netDebt: 100, shares: 10 };
  it('computes free cash flow and terminal value correctly', () => {
    const r = dcf(inp);
    // Year 1: revenue 1100, EBIT 220, NOPAT 165, D&A = capex → FCF 165
    expect(r.years[0].fcf).toBeCloseTo(165, 8);
    const fcf5 = 1000 * 1.1 ** 5 * 0.2 * 0.75;
    expect(r.terminalValue).toBeCloseTo((fcf5 * 1.02) / 0.08, 6);
    const manualPv = r.years.reduce((s, y, i) => s + y.fcf / 1.1 ** (i + 1), 0) + r.terminalValue / 1.1 ** 5;
    expect(r.enterpriseValue).toBeCloseTo(manualPv, 6);
    expect(r.perShare).toBeCloseTo((manualPv - 100) / 10, 6);
  });
  it('sensitivity grid: value falls as WACC rises, rises with growth', () => {
    const g = dcfSensitivity(inp, [0.08, 0.1, 0.12], [0.01, 0.02, 0.03]);
    expect(g[0][1]).toBeGreaterThan(g[1][1]);
    expect(g[1][2]).toBeGreaterThan(g[1][0]);
  });
});

describe('dividend discount', () => {
  it('Gordon growth: D0=2, g=5%, r=10% → 42', () => {
    expect(gordonGrowth(2, 0.1, 0.05).value).toBeCloseTo(42, 10);
  });
  it('two-stage equals Gordon when both stages share the same growth', () => {
    expect(twoStageDdm(2, 0.1, 0.05, 5, 0.05).value).toBeCloseTo(42, 8);
  });
  it('median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});
