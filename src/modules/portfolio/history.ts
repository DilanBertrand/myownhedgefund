/** Load daily closes for several securities and line them up on common dates. */
import { getCandles } from '../../lib/data/market';
import type { Meta, Range, Security } from '../../lib/data/types';

export interface Aligned { dates: string[]; closes: Record<string, number[]>; metas: Record<string, Meta>; failed: Record<string, string> }

/**
 * Uses the benchmark's trading days as the calendar. Assets that trade on other
 * days (crypto trades weekends) are sampled on those days; gaps are filled with
 * the last known price (forward-fill) so every series has the same length.
 */
export async function loadAligned(secs: Security[], benchmark: Security, range: Range = '1Y'): Promise<Aligned> {
  const all = [benchmark, ...secs.filter((s) => s.symbol !== benchmark.symbol)];
  const res = await Promise.all(all.map(async (s) => {
    try { const c = await getCandles(s, range, '1day'); return { s, c }; } catch (e) { return { s, err: e instanceof Error ? e.message : String(e) }; }
  }));
  const failed: Record<string, string> = {}, metas: Record<string, Meta> = {};
  const maps: Record<string, Map<string, number>> = {};
  for (const r of res) {
    if ('err' in r) { failed[r.s.symbol] = r.err!; continue; }
    metas[r.s.symbol] = r.c!.meta;
    maps[r.s.symbol] = new Map(r.c!.data.map((k) => [new Date(k.time * 1000).toISOString().slice(0, 10), k.close]));
  }
  const bm = maps[benchmark.symbol];
  const calendar = bm ? [...bm.keys()].sort() : [...new Set(Object.values(maps).flatMap((m) => [...m.keys()]))].sort();
  const closes: Record<string, number[]> = {};
  for (const [sym, m] of Object.entries(maps)) {
    const sorted = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const out: number[] = [];
    let j = 0, last = NaN;
    for (const d of calendar) {
      while (j < sorted.length && sorted[j][0] <= d) { last = sorted[j][1]; j++; }
      out.push(last);
    }
    closes[sym] = out;
  }
  // Drop leading dates where any series has no price yet.
  let start = 0;
  while (start < calendar.length && Object.values(closes).some((c) => !Number.isFinite(c[start]))) start++;
  return { dates: calendar.slice(start), closes: Object.fromEntries(Object.entries(closes).map(([k, v]) => [k, v.slice(start)])), metas, failed };
}
