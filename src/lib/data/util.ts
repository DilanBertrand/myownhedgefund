/** Parse a value to a finite number, or undefined ("None", "-", "" → undefined). */
export function num(x: unknown): number | undefined {
  if (x === null || x === undefined || x === '' || x === 'None' || x === '-') return undefined;
  const n = typeof x === 'number' ? x : Number(x);
  return Number.isFinite(n) ? n : undefined;
}

/** Percent number (25.3) → fraction (0.253). */
export const pct = (x: unknown) => { const n = num(x); return n === undefined ? undefined : n / 100; };

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export function daysAgo(n: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

export function rangeToDays(r: string): number {
  switch (r) {
    case '1D': return 1; case '5D': return 7; case '1M': return 31; case '3M': return 92; case '6M': return 183;
    case 'YTD': { const n = new Date(); return Math.ceil((n.getTime() - Date.UTC(n.getUTCFullYear(), 0, 1)) / 86_400_000) + 1; }
    case '1Y': return 366; case '2Y': return 731; case '5Y': return 1827; default: return 365 * 30;
  }
}

/** Simple deterministic hash for seeding DEMO data from a symbol. */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
