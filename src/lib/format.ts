/** Number formatting helpers used across the UI. */

export const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** 1234567 → "1.23M" ; 2.5e12 → "2.50T" */
export function fmtCompact(x?: number, digits = 2): string {
  if (!isNum(x)) return '—';
  const a = Math.abs(x);
  const s = x < 0 ? '-' : '';
  if (a >= 1e12) return `${s}${(a / 1e12).toFixed(digits)}T`;
  if (a >= 1e9) return `${s}${(a / 1e9).toFixed(digits)}B`;
  if (a >= 1e6) return `${s}${(a / 1e6).toFixed(digits)}M`;
  if (a >= 1e3) return `${s}${(a / 1e3).toFixed(digits)}K`;
  return `${s}${a.toFixed(digits)}`;
}

export const fmtMoney = (x?: number, digits = 2) => (isNum(x) ? `$${fmtCompact(x, digits)}`.replace('$-', '-$') : '—');

/** Price with sensible decimals: 0.000123 → 0.000123, 12.3456 → 12.35, 45123 → 45,123.00 */
export function fmtPrice(x?: number): string {
  if (!isNum(x)) return '—';
  const a = Math.abs(x);
  const d = a >= 1000 ? 2 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6;
  return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function fmtNum(x?: number, digits = 2): string {
  if (!isNum(x)) return '—';
  return x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Fraction → percent string: 0.1234 → "12.34%" */
export function fmtPct(x?: number, digits = 2, signed = false): string {
  if (!isNum(x)) return '—';
  const v = (x * 100).toFixed(digits);
  return `${signed && x > 0 ? '+' : ''}${v}%`;
}

export const fmtMult = (x?: number, digits = 1) => (isNum(x) ? `${x.toFixed(digits)}×` : '—');

export const signClass = (x?: number) => (!isNum(x) || x === 0 ? 'text-zinc-300' : x > 0 ? 'text-up' : 'text-down');

/** Background colour for a % change heatmap cell (fraction input). */
export function heatColor(pct?: number, scale = 0.05): string {
  if (!isNum(pct)) return 'transparent';
  const t = Math.max(-1, Math.min(1, pct / scale));
  const a = 0.12 + Math.abs(t) * 0.55;
  return t >= 0 ? `rgba(16, 185, 129, ${a})` : `rgba(239, 68, 68, ${a})`;
}

export function fmtTime(ms?: number): string {
  if (!isNum(ms)) return '—';
  const d = new Date(ms);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString('en-US', { hour12: false })
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined }) + ' ' + d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
