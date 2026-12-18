/**
 * SAVED MARKET SNAPSHOT — real end-of-day data that ships with the website
 * (built daily by scripts/snapshot.mjs on GitHub's servers from free sources).
 *
 * The files live under /snapshot/ next to the app. The service worker keeps a
 * copy on the device after "Save for offline", so everything here also works
 * on a plane. Nothing here is synthetic: it is real data from the last close.
 */
import type { Candle, Quote, Profile, Metrics, Financials, NewsItem, YieldCurve, SeriesPoint, EarningsRecord } from '../types';

export const SNAP_BASE = `${import.meta.env.BASE_URL}snapshot/`;
export const SNAP_CACHE = 'market-snapshot';

export interface SnapIndex {
  v: number;
  builtAt: number;
  asOf: string | null;
  prices: Record<string, { src: string; n: number; last: number; crypto?: boolean }>;
  fundamentals: string[];
  news: string[];
  crypto: string[];
  datasets: { yields?: { n: number; last: string }; fx?: { n: number; last: string }; macro?: Record<string, string> };
  sources: Record<string, string>;
  files: string[];
}

interface PackedBars { s: string; src: string; t0: number; dt: number[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }
export interface SnapFund { profile: Profile; metrics: Metrics; annual?: Financials; quarter?: Financials; src: string }

const fname = (sym: string) => sym.replace(/[^A-Za-z0-9.-]/g, '_');
const memo = new Map<string, Promise<unknown>>();

async function json<T>(rel: string): Promise<T> {
  let p = memo.get(rel) as Promise<T> | undefined;
  if (!p) {
    p = (async () => {
      let res: Response | undefined;
      try { res = await fetch(SNAP_BASE + rel); } catch { /* offline and not controlled by the service worker */ }
      if (!res?.ok && typeof caches !== 'undefined') res = (await caches.open(SNAP_CACHE).then((c) => c.match(SNAP_BASE + rel)).catch(() => undefined)) ?? res;
      if (!res?.ok) throw new Error(`snapshot ${rel}: ${res?.status ?? 'unreachable'}`);
      return (await res.json()) as T;
    })();
    memo.set(rel, p);
    p.catch(() => memo.delete(rel));
  }
  return p;
}

let idxAt = 0;
/** The snapshot's table of contents (null when this build has no snapshot). */
export async function index(): Promise<SnapIndex | null> {
  if (Date.now() - idxAt > 30 * 60_000) { memo.delete('index.json'); idxAt = Date.now(); }
  try {
    const i = await json<SnapIndex>('index.json');
    return i && i.v === 1 ? i : null;
  } catch { return null; }
}

/** Forget memoised files (after a new snapshot was downloaded). */
export function resetSnapshotMemo() { memo.clear(); idxAt = 0; }

const dayMs = (d: number) => d * 86_400_000;
export const asOfMs = (i: SnapIndex) => (i.asOf ? Date.parse(i.asOf) + 21 * 3_600_000 : i.builtAt); // ~4pm New York

export async function candles(symbol: string): Promise<{ data: Candle[]; asOf: number } | undefined> {
  const i = await index();
  const p = i?.prices[symbol.toUpperCase()];
  if (!p) return undefined;
  const b = await json<PackedBars>(`px/${fname(symbol.toUpperCase())}.json`);
  let d = b.t0;
  const t = b.dt.map((x) => (d += x));
  const data: Candle[] = t.map((t, k) => ({ time: t * 86400, open: b.o[k] ?? b.c[k], high: b.h[k] ?? b.c[k], low: b.l[k] ?? b.c[k], close: b.c[k], volume: b.v[k] ?? 0 }));
  // Coins trade 24/7: the last bar is the day in progress when the snapshot was built.
  return { data, asOf: p.crypto ? Math.min(i!.builtAt, Date.now()) : dayMs(p.last) + 21 * 3_600_000 };
}

export async function quote(symbol: string): Promise<{ data: Quote; asOf: number } | undefined> {
  const c = await candles(symbol);
  if (!c || c.data.length < 2) return undefined;
  const last = c.data[c.data.length - 1], prev = c.data[c.data.length - 2];
  return { data: { symbol: symbol.toUpperCase(), price: last.close, change: last.close - prev.close, changePct: last.close / prev.close - 1, open: last.open, high: last.high, low: last.low, prevClose: prev.close, volume: last.volume, time: c.asOf }, asOf: c.asOf };
}

export async function fundamentals(symbol: string): Promise<{ data: SnapFund; asOf: number } | undefined> {
  const i = await index();
  if (!i?.fundamentals.includes(symbol.toUpperCase())) return undefined;
  const f = await json<SnapFund>(`fund/${fname(symbol.toUpperCase())}.json`);
  return { data: f, asOf: asOfMs(i) };
}

export async function earnings(symbol: string): Promise<{ data: EarningsRecord[]; asOf: number } | undefined> {
  const f = await fundamentals(symbol);
  const q = f?.data.quarter?.income ?? [];
  const recs = q.filter((p) => p.items.epsDiluted ?? p.items.eps).map((p) => ({ period: p.date, actual: p.items.epsDiluted ?? p.items.eps }));
  return recs.length && f ? { data: recs, asOf: f.asOf } : undefined;
}

export async function yieldCurves(): Promise<{ data: YieldCurve[]; asOf: number } | undefined> {
  const i = await index();
  if (!i?.datasets.yields) return undefined;
  const y = await json<{ cols: [string, number][]; rows: (string | number | null)[][] }>('yields.json');
  const data = y.rows.map((r) => ({ date: String(r[0]), points: y.cols.map(([tenor, t], k) => ({ tenor, t, y: r[k + 1] as number | null })).filter((p): p is { tenor: string; t: number; y: number } => p.y != null) }));
  return { data, asOf: Date.parse(data[0].date) + 22 * 3_600_000 };
}

/** Daily FX rate for base/quote built from the USD table (cross rates when neither side is USD). */
export async function fxSeries(base: string, quote: string): Promise<{ data: SeriesPoint[]; asOf: number } | undefined> {
  const i = await index();
  if (!i?.datasets.fx) return undefined;
  const fx = await json<{ base: string; dates: string[]; rates: Record<string, (number | null)[]> }>('fx.json');
  const col = (c: string) => (c === 'USD' ? fx.dates.map(() => 1) : fx.rates[c]);
  const b = col(base.toUpperCase()), q = col(quote.toUpperCase());
  if (!b || !q) return undefined;
  const data = fx.dates.map((date, k) => ({ date, value: q[k] != null && b[k] ? (q[k] as number) / (b[k] as number) : NaN })).filter((p) => Number.isFinite(p.value));
  return data.length ? { data, asOf: Date.parse(data[data.length - 1].date) + 15 * 3_600_000 } : undefined;
}

export async function macro(id: string): Promise<{ data: SeriesPoint[]; asOf: number } | undefined> {
  const i = await index();
  if (!i?.datasets.macro?.[id]) return undefined;
  const m = await json<Record<string, SeriesPoint[]>>('macro.json');
  return m[id]?.length ? { data: m[id], asOf: i.builtAt } : undefined;
}

export async function news(key = '_market'): Promise<{ data: NewsItem[]; asOf: number } | undefined> {
  const i = await index();
  if (!i?.news.includes(key)) return undefined;
  const n = await json<Record<string, NewsItem[]>>('news.json');
  return n[key]?.length ? { data: n[key], asOf: i.builtAt } : undefined;
}
