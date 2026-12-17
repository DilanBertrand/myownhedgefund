/**
 * Bloomberg-style command parsing.
 *   "AAPL US EQUITY GP" → load AAPL (equity) and open GP
 *   "BTC CRYPTO"        → load BTC (crypto), default function
 *   "US10Y"             → rate security → yield curve
 *   "EURUSD CURNCY GP"  → FX chart
 *   "FA"                → run FA on the active panel's ticker
 *   "is it expensive?"  → no exact match → suggestions
 */
import { FN_BY_CODE } from './functions';
import { guessKind, RATE_SYMBOLS, lookupRef } from '../data/universe';
import type { Security, AssetKind } from '../data/types';

const YELLOW_KEYS: Record<string, AssetKind> = {
  EQUITY: 'equity', EQ: 'equity', CRYPTO: 'crypto', CURNCY: 'fx', FX: 'fx', GOVT: 'rate', INDEX: 'index', CMDTY: 'commodity', CORP: 'equity',
};
const MARKETS = new Set(['US', 'UN', 'UW', 'UQ', 'LN', 'GR', 'FP', 'JP', 'CN']);

export interface ParsedCommand {
  security?: Security;
  fn?: string;
  /** true when the input looks like natural language rather than a command */
  isQuestion: boolean;
  raw: string;
}

export function defaultFunctionFor(kind: AssetKind): string {
  switch (kind) {
    case 'crypto': return 'GP';
    case 'fx': return 'GP';
    case 'rate': return 'YCRV';
    default: return 'DES';
  }
}

export function parseCommand(input: string): ParsedCommand {
  const raw = input.trim();
  const tokens = raw.toUpperCase().replace(/[<>]/g, ' ').split(/\s+/).filter(Boolean);
  if (!tokens.length) return { isQuestion: false, raw };
  // Natural language: many words, or contains lowercase words that aren't commands
  const lowerWords = raw.split(/\s+/).filter((w) => /^[a-z]/.test(w) && !FN_BY_CODE[w.toUpperCase()] && !YELLOW_KEYS[w.toUpperCase()]);
  if (raw.includes('?') || lowerWords.length >= 2) return { isQuestion: true, raw };

  let fn: string | undefined;
  let kind: AssetKind | undefined;
  let symbol: string | undefined;
  tokens.forEach((tk, i) => {
    const next = tokens[i + 1];
    if (symbol && !kind && YELLOW_KEYS[tk]) { kind = YELLOW_KEYS[tk]; return; }
    if (FN_BY_CODE[tk] && !fn) {
      // "W US EQUITY" → W is a ticker (Wayfair), not the watchlist function.
      const looksLikeTicker = i === 0 && !!next && (!!YELLOW_KEYS[next] || MARKETS.has(next));
      if (!looksLikeTicker) { fn = tk; return; }
    }
    if (YELLOW_KEYS[tk] && !kind) { kind = YELLOW_KEYS[tk]; return; }
    if (MARKETS.has(tk) && symbol) return;
    if (!symbol && /^[A-Z0-9.\-^]{1,12}$/.test(tk)) symbol = tk;
  });
  if (!symbol) return { fn, isQuestion: !fn, raw };
  // Normalise some common aliases
  const alias: Record<string, string> = { XBT: 'BTC', 'BTC-USD': 'BTC', 'ETH-USD': 'ETH', 'EUR/USD': 'EURUSD', US10: 'US10Y', TNX: 'US10Y', GOLD: 'PAXG' };
  symbol = alias[symbol] ?? symbol;
  if (symbol.endsWith('USDT') && kind !== 'equity') { symbol = symbol.replace(/USDT$/, ''); kind = 'crypto'; }
  const k = kind ?? (RATE_SYMBOLS[symbol] ? 'rate' : guessKind(symbol));
  const security: Security = { symbol, kind: k === 'index' || k === 'commodity' ? 'equity' : k, name: lookupRef(symbol)?.name };
  return { security, fn, isQuestion: false, raw };
}

export function displaySecurity(s?: Security): string {
  if (!s) return '';
  const yk = { equity: 'US EQUITY', crypto: 'CRYPTO', fx: 'CURNCY', rate: 'GOVT', index: 'INDEX', commodity: 'CMDTY' }[s.kind];
  return `${s.symbol} ${yk}`;
}
