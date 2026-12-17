import { describe, it, expect } from 'vitest';
import { parseCommand } from '../command';
import { suggestFunctions } from '../functions';
import { GLOSSARY, TERM_BY_ID } from '../glossary';

describe('command parser', () => {
  it('parses Bloomberg-style commands', () => {
    const a = parseCommand('AAPL US EQUITY GP');
    expect(a.security).toMatchObject({ symbol: 'AAPL', kind: 'equity' });
    expect(a.fn).toBe('GP');
    expect(parseCommand('BTC CRYPTO').security).toMatchObject({ symbol: 'BTC', kind: 'crypto' });
    expect(parseCommand('US10Y').security?.kind).toBe('rate');
    expect(parseCommand('EURUSD CURNCY').security?.kind).toBe('fx');
    expect(parseCommand('FA').fn).toBe('FA');
    expect(parseCommand('FA').security).toBeUndefined();
    expect(parseCommand('W US EQUITY').security?.symbol).toBe('W');
    expect(parseCommand('CRYPTO').fn).toBe('CRYPTO');
    expect(parseCommand('msft fa')).toMatchObject({ fn: 'FA', security: { symbol: 'MSFT' } });
    expect(parseCommand('YCRV').fn).toBe('YCRV');
  });
  it('detects questions and suggests functions', () => {
    expect(parseCommand('is this stock expensive?').isQuestion).toBe(true);
    const s = suggestFunctions('is this stock expensive?').map((x) => x.fn.code);
    expect(s).toContain('RV');
    expect(suggestFunctions('show me bonds').map((x) => x.fn.code)).toContain('YCRV');
    expect(suggestFunctions('how risky is my portfolio').map((x) => x.fn.code)[0]).toBe('PORT');
  });
});

describe('glossary integrity', () => {
  it('has unique ids and valid related links', () => {
    const ids = new Set<string>();
    for (const t of GLOSSARY) {
      expect(ids.has(t.id), `duplicate ${t.id}`).toBe(false);
      ids.add(t.id);
      expect(t.what.length).toBeGreaterThan(10);
      expect(t.read.length).toBeGreaterThan(10);
      expect(t.example.length).toBeGreaterThan(5);
    }
    for (const t of GLOSSARY) for (const r of t.related) expect(TERM_BY_ID[r], `${t.id} → ${r}`).toBeDefined();
  });
});
