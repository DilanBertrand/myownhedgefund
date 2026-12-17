/**
 * Where option chains come from, in order:
 *  1. a file you imported (CSV or JSON) — kept in this browser session,
 *  2. Tradier (free developer token) if configured,
 *  3. otherwise a MODEL chain priced with Black-Scholes from the live/DEMO spot
 *     and historical volatility plus a typical skew — always labelled MODEL.
 * Every analytic (IV, Greeks, smile) is computed locally either way.
 */
import Papa from 'papaparse';
import { useSyncExternalStore } from 'react';
import { useData } from '../../lib/data/useData';
import { getQuote, getCandles } from '../../lib/data/market';
import * as tradier from '../../lib/data/providers/tradier';
import { hasKey } from '../../store/settings';
import { bsPrice, impliedVol } from '../../lib/quant/options';
import { logReturns, stdev } from '../../lib/quant/stats';
import { isoDate } from '../../lib/data/util';
import type { Meta, OptionChain, OptionQuote } from '../../lib/data/types';

/* ----------------------- imported chains (session) ----------------------- */
const imported = new Map<string, OptionChain>();
const subs = new Set<() => void>();
let ver = 0;
const KEY = 'terminal-imported-chains';
try { const raw = sessionStorage.getItem(KEY); if (raw) for (const c of JSON.parse(raw) as OptionChain[]) imported.set(c.underlying, c); } catch { /* ignore */ }
function save() { try { sessionStorage.setItem(KEY, JSON.stringify([...imported.values()])); } catch { /* quota */ } ver++; subs.forEach((f) => f()); }
export function setImported(c: OptionChain) { imported.set(c.underlying.toUpperCase(), c); save(); }
export function clearImported(sym: string) { imported.delete(sym.toUpperCase()); save(); }
export function useImported(sym: string) {
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ver);
  return imported.get(sym.toUpperCase());
}

const ALIASES: Record<string, keyof OptionQuote> = {
  type: 'type', option_type: 'type', cp: 'type', callput: 'type', right: 'type', strike: 'strike', k: 'strike', strike_price: 'strike',
  expiry: 'expiry', expiration: 'expiry', expiration_date: 'expiry', exp: 'expiry', maturity: 'expiry', bid: 'bid', ask: 'ask', last: 'last', lastprice: 'last', last_price: 'last', price: 'last',
  volume: 'volume', vol: 'volume', openinterest: 'openInterest', open_interest: 'openInterest', oi: 'openInterest', iv: 'iv', impliedvolatility: 'iv', implied_volatility: 'iv', mid_iv: 'iv',
};
function normType(v: unknown): 'call' | 'put' | undefined {
  const s = String(v ?? '').trim().toLowerCase();
  return s.startsWith('c') ? 'call' : s.startsWith('p') ? 'put' : undefined;
}
function normDate(v: unknown): string {
  const s = String(v ?? '').trim();
  const d = /^\d{8}$/.test(s) ? new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`) : new Date(s);
  return Number.isNaN(d.getTime()) ? s : isoDate(d);
}
/** Turn rows with flexible column names into option quotes. IV given as 25 or 0.25 both work. */
function rowsToQuotes(rows: Record<string, unknown>[]): OptionQuote[] {
  const out: OptionQuote[] = [];
  for (const raw of rows) {
    const r: Partial<Record<keyof OptionQuote, unknown>> = {};
    for (const [k, v] of Object.entries(raw)) { const a = ALIASES[k.toLowerCase().replace(/[\s.-]/g, '')] ?? ALIASES[k.toLowerCase()]; if (a) r[a] = v; }
    const type = normType(r.type), strike = Number(r.strike);
    if (!type || !Number.isFinite(strike)) continue;
    const n = (x: unknown) => { const v = Number(x); return Number.isFinite(v) ? v : undefined; };
    let iv = n(r.iv); if (iv !== undefined && iv > 3) iv /= 100;
    out.push({ type, strike, expiry: normDate(r.expiry), bid: n(r.bid), ask: n(r.ask), last: n(r.last), volume: n(r.volume), openInterest: n(r.openInterest), iv });
  }
  return out;
}
export function parseChainFile(text: string, name: string, underlying: string, spot: number): OptionChain {
  let quotes: OptionQuote[];
  if (name.toLowerCase().endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
    const j = JSON.parse(text);
    const arr = Array.isArray(j) ? j : j.quotes ?? j.options?.option ?? j.data ?? [];
    quotes = rowsToQuotes(arr);
    if (!Array.isArray(j) && j.spot) spot = Number(j.spot) || spot;
  } else {
    const p = Papa.parse<Record<string, unknown>>(text.trim(), { header: true, dynamicTyping: true, skipEmptyLines: true });
    quotes = rowsToQuotes(p.data);
  }
  if (!quotes.length) throw new Error('No option rows found. Expected columns: type, strike, expiry, bid, ask (optional: last, volume, openInterest, iv).');
  return { underlying: underlying.toUpperCase(), spot, asOf: new Date().toISOString(), quotes };
}
export const SAMPLE_CSV = 'type,strike,expiry,bid,ask,last,volume,openInterest,iv\ncall,100,2025-12-19,6.10,6.30,6.20,1200,5400,0.24\nput,100,2025-12-19,4.90,5.10,5.00,900,4100,0.26';

/* ----------------------- model (synthetic) chain ----------------------- */
/** Standard monthly expiry: third Friday of the month. */
function thirdFriday(y: number, m: number) { const d = new Date(Date.UTC(y, m, 1)); const off = (5 - d.getUTCDay() + 7) % 7; return new Date(Date.UTC(y, m, 1 + off + 14)); }
export function modelExpiries(now = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < 8 && i < 14; i++) { const d = thirdFriday(now.getUTCFullYear(), now.getUTCMonth() + i); if (d.getTime() > now.getTime() + 2 * 864e5) out.push(isoDate(d)); }
  return out;
}
/** Strike spacing used by US exchanges, roughly. */
export const strikeStep = (s: number) => (s < 25 ? 0.5 : s < 100 ? 1 : s < 250 ? 2.5 : s < 1000 ? 5 : s < 5000 ? 25 : 100);
/**
 * A realistic-looking smile: equity options usually have higher IV for low
 * strikes (crash protection is in demand) and slightly higher for far-out calls.
 */
export function modelIv(baseVol: number, S: number, K: number, T: number) {
  const m = Math.log(K / S) / Math.sqrt(Math.max(T, 1 / 52));
  return Math.max(0.05, baseVol * (1 - 0.35 * m + 0.25 * m * m) + 0.015 * Math.sqrt(T));
}
export function modelChain(underlying: string, S: number, baseVol: number, r: number): OptionChain {
  const quotes: OptionQuote[] = [];
  const step = strikeStep(S);
  const now = Date.now();
  for (const exp of modelExpiries()) {
    const T = (Date.parse(exp) - now) / (365 * 864e5);
    const width = Math.max(step * 8, S * baseVol * Math.sqrt(T) * 2.2);
    const lo = Math.max(step, Math.floor((S - width) / step) * step), hi = Math.ceil((S + width) / step) * step;
    for (let K = lo; K <= hi + 1e-9; K += step) {
      const iv = modelIv(baseVol, S, K, T);
      for (const type of ['call', 'put'] as const) {
        const p = bsPrice({ S, K, T, r, sigma: iv, type });
        const spread = Math.max(0.01, p * 0.03);
        quotes.push({ type, strike: +K.toFixed(2), expiry: exp, bid: Math.max(0, +(p - spread / 2).toFixed(2)), ask: +(p + spread / 2).toFixed(2), last: +p.toFixed(2), iv });
      }
    }
  }
  return { underlying, spot: S, asOf: new Date().toISOString(), quotes };
}

/* ----------------------- unified hook ----------------------- */
export interface ChainResult { chain?: OptionChain; meta?: Meta; spot?: number; hv?: number; loading: boolean; error?: unknown; reload: () => void; mode: 'import' | 'tradier' | 'model' }

/** Mid price, the usual "fair" quote between bid and ask. */
export const mid = (q: OptionQuote) => (q.bid !== undefined && q.ask !== undefined && q.ask > 0 ? (q.bid + q.ask) / 2 : q.last);

/** Fill in missing implied vols by solving Black-Scholes for the mid price. */
export function withIv(c: OptionChain, r: number): OptionChain {
  const now = Date.now();
  return { ...c, quotes: c.quotes.map((q) => {
    if (q.iv !== undefined && q.iv > 0) return q;
    const p = mid(q), T = (Date.parse(q.expiry) - now) / (365 * 864e5);
    if (!p || T <= 0) return q;
    const iv = impliedVol(p, { S: c.spot, K: q.strike, T, r, type: q.type });
    return Number.isFinite(iv) ? { ...q, iv } : q;
  }) };
}

export function useChain(symbol: string, kind: string, r: number): ChainResult {
  const imp = useImported(symbol);
  const q = useData(`quote:${kind}:${symbol}`, () => getQuote({ symbol, kind: kind as 'equity' }), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const c = useData(`candles:${kind}:${symbol}:1Y:1day`, () => getCandles({ symbol, kind: kind as 'equity' }, '1Y', '1day'), { maxAgeMs: 3_600_000 });
  const tr = useData(!imp && hasKey('tradier') && kind === 'equity' ? `tradier:${symbol}` : null, async () => {
    const exps = await tradier.expirations(symbol);
    const chains = await Promise.all(exps.slice(0, 6).map((e) => tradier.chain(symbol, e)));
    return chains.flat();
  }, { maxAgeMs: 5 * 60_000 });
  const closes = c.data?.data.map((x) => x.close) ?? [];
  // Historical volatility: standard deviation of daily log returns × √252.
  const hv = closes.length > 30 ? stdev(logReturns(closes.slice(-63))) * Math.sqrt(252) : undefined;
  const spot = q.data?.data.price ?? closes[closes.length - 1];
  const reload = () => { q.reload(); c.reload(); tr.reload(); };
  if (imp) return { chain: withIv({ ...imp, spot: imp.spot || spot || 0 }, r), spot: imp.spot || spot, hv, loading: false, mode: 'import', reload, meta: { source: 'Imported file', asOf: Date.parse(imp.asOf) } };
  if (tr.data && spot) return { chain: withIv({ underlying: symbol, spot, asOf: new Date().toISOString(), quotes: tr.data }, r), spot, hv, loading: false, mode: 'tradier', reload, meta: { source: 'Tradier', asOf: Date.now(), delay: 'Delayed (sandbox)' } };
  if (!spot) return { loading: q.loading || c.loading, error: q.error ?? c.error, reload, mode: 'model' };
  const base = Math.min(1.5, Math.max(0.08, hv ?? 0.3));
  return {
    chain: modelChain(symbol, spot, base, r), spot, hv, loading: false, mode: 'model', reload,
    meta: { source: `MODEL chain (Black-Scholes from ${q.data?.meta.demo ? 'DEMO' : 'live'} spot, HV ${(base * 100).toFixed(0)}% + typical skew)`, asOf: Date.now(), demo: true,
      attempts: tr.error ? [{ provider: 'tradier', error: String((tr.error as Error).message ?? tr.error) }] : undefined },
  };
}
