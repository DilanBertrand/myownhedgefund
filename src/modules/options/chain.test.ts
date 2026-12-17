import { describe, it, expect } from 'vitest';
import { parseChainFile, modelExpiries, strikeStep, modelIv } from './chain';

describe('option chain import', () => {
  it('parses CSV with column aliases and percentage IVs', () => {
    const csv = 'Type,Strike,Expiration,Bid,Ask,IV\nC,100,2027-01-15,5.1,5.3,24\nP,100,2027-01-15,4.8,5.0,0.26';
    const c = parseChainFile(csv, 'x.csv', 'abc', 100);
    expect(c.underlying).toBe('ABC');
    expect(c.quotes).toHaveLength(2);
    expect(c.quotes[0]).toMatchObject({ type: 'call', strike: 100, bid: 5.1, ask: 5.3 });
    expect(c.quotes[0].iv).toBeCloseTo(0.24, 10);
    expect(c.quotes[1].type).toBe('put');
  });
  it('parses JSON and takes the spot price from the file', () => {
    const c = parseChainFile(JSON.stringify({ spot: 123, quotes: [{ type: 'call', strike: 120, expiry: '2027-01-15', last: 6 }] }), 'c.json', 'X', 1);
    expect(c.spot).toBe(123);
    expect(c.quotes[0].last).toBe(6);
  });
  it('rejects files without option rows', () => expect(() => parseChainFile('a,b\n1,2', 'x.csv', 'X', 1)).toThrow());
});

describe('model chain helpers', () => {
  it('monthly expiries are third Fridays', () => {
    for (const e of modelExpiries(new Date('2026-12-17T00:00:00Z'))) {
      const d = new Date(`${e}T00:00:00Z`);
      expect(d.getUTCDay()).toBe(5);
      expect(d.getUTCDate()).toBeGreaterThanOrEqual(15);
      expect(d.getUTCDate()).toBeLessThanOrEqual(21);
    }
  });
  it('strike spacing grows with price', () => expect([strikeStep(10), strikeStep(50), strikeStep(150), strikeStep(500)]).toEqual([0.5, 1, 2.5, 5]));
  it('model smile has a downside skew', () => expect(modelIv(0.2, 100, 80, 0.25)).toBeGreaterThan(modelIv(0.2, 100, 120, 0.25)));
});
