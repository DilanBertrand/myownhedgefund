import { describe, it, expect } from 'vitest';
import { reportCard, rangePosition } from '../reportCard';

describe('stock report card', () => {
  const base = { symbol: 'X' };
  it('flags a loss-making company', () => {
    const c = reportCard({ ...base, pe: -5, netMargin: -0.1 });
    expect(c.find((x) => x.key === 'val')?.tone).toBe('warn');
    expect(c.find((x) => x.key === 'margin')?.label).toBe('Losing money');
  });
  it('grades valuation bands', () => {
    expect(reportCard({ ...base, pe: 12 })[0].label).toBe('Cheaper side');
    expect(reportCard({ ...base, pe: 22 })[0].label).toBe('Around the market average');
    expect(reportCard({ ...base, pe: 60 })[0].label).toBe('Very pricey');
  });
  it('turns a 2% yield into dollars per $10,000', () => {
    expect(reportCard({ ...base, dividendYield: 0.02 })[0].text).toContain('$200');
  });
  it('skips cards without data and never invents numbers', () => expect(reportCard(base)).toEqual([]));
  it('52-week range position is clamped between 0 and 1', () => {
    expect(rangePosition(150, 100, 200)).toBe(0.5);
    expect(rangePosition(250, 100, 200)).toBe(1);
    expect(rangePosition(1, undefined, 2)).toBeUndefined();
  });
});
