/**
 * BOND MATH
 *
 * A plain-vanilla bond pays a fixed coupon every period and returns the face
 * value (usually $100 or $1,000) at maturity. Its price is simply the present
 * value of all those future cash flows, discounted at the bond's yield.
 *
 * Key idea: price and yield move in OPPOSITE directions. If yields rise,
 * future cash flows are worth less today, so the price falls.
 */
import type { CalcStep } from './types';

export interface BondInputs {
  /** face (par) value, e.g. 100 */
  face: number;
  /** annual coupon rate as a fraction, e.g. 0.05 for 5% */
  couponRate: number;
  /** years until maturity (can be fractional, e.g. 4.25) */
  years: number;
  /** coupon payments per year (1 = annual, 2 = semi-annual as for US Treasuries) */
  freq: number;
}

export interface BondCashflow { period: number; t: number; cf: number; df: number; pv: number }

/**
 * Break a bond into its remaining cash flows.
 * n = number of coupons left; a = fraction of the current coupon period already elapsed.
 * Cash flow k arrives (k − a) periods from now.
 */
export function bondSchedule(b: BondInputs, ytm: number): { flows: BondCashflow[]; accruedFraction: number } {
  const totalPeriods = b.years * b.freq;
  const n = Math.max(1, Math.ceil(totalPeriods - 1e-9));
  const a = n - totalPeriods; // elapsed fraction of the current period (0 ≤ a < 1)
  const c = (b.face * b.couponRate) / b.freq;
  const y = ytm / b.freq;
  const flows: BondCashflow[] = [];
  for (let k = 1; k <= n; k++) {
    const periods = k - a;
    const cf = c + (k === n ? b.face : 0);
    const df = 1 / (1 + y) ** periods;
    flows.push({ period: k, t: periods / b.freq, cf, df, pv: cf * df });
  }
  return { flows, accruedFraction: a };
}

/** Full ("dirty") price = PV of all cash flows. Clean price = dirty − accrued interest. */
export function bondPrice(b: BondInputs, ytm: number) {
  const { flows, accruedFraction } = bondSchedule(b, ytm);
  const dirty = flows.reduce((s, f) => s + f.pv, 0);
  const accrued = ((b.face * b.couponRate) / b.freq) * accruedFraction;
  return { dirty, clean: dirty - accrued, accrued };
}

/** Solve for the yield that makes the bond's clean price equal `cleanPrice` (bisection + Newton). */
export function bondYield(b: BondInputs, cleanPrice: number): number {
  let lo = -0.99, hi = 2;
  const f = (y: number) => bondPrice(b, y).clean - cleanPrice;
  let y = b.couponRate || 0.05;
  for (let i = 0; i < 50; i++) {
    const p = f(y);
    if (Math.abs(p) < 1e-10) return y;
    const dp = (f(y + 1e-6) - f(y - 1e-6)) / 2e-6;
    const next = y - p / dp;
    if (!Number.isFinite(next) || next <= lo || next >= hi) break;
    y = next;
  }
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface BondRisk {
  dirty: number; clean: number; accrued: number;
  /** Weighted-average time (years) until you get your money back */
  macaulay: number;
  /** % price change for a 1-percentage-point (100bp) change in yield */
  modified: number;
  /** curvature: how much duration itself changes as yields move */
  convexity: number;
  /** $ change in price for a 1 basis point (0.01%) rise in yield (per the face given) */
  dv01: number;
  currentYield: number;
}

export function bondRisk(b: BondInputs, ytm: number): BondRisk {
  const { flows } = bondSchedule(b, ytm);
  const { dirty, clean, accrued } = bondPrice(b, ytm);
  const y = ytm / b.freq;
  // Macaulay: average time of the cash flows, weighted by their present value.
  const macaulay = flows.reduce((s, f) => s + f.t * f.pv, 0) / dirty;
  // Modified duration adjusts Macaulay for compounding: D_mod = D_mac / (1 + y/f)
  const modified = macaulay / (1 + y);
  // Convexity (in years²): Σ CF·p(p+1)/(1+y)^(p+2) / (P·f²) where p = periods
  const convexity = flows.reduce((s, f) => {
    const p = f.t * b.freq;
    return s + (f.cf * p * (p + 1)) / (1 + y) ** (p + 2);
  }, 0) / (dirty * b.freq * b.freq);
  const dv01 = modified * dirty * 0.0001;
  return { dirty, clean, accrued, macaulay, modified, convexity, dv01, currentYield: (b.face * b.couponRate) / clean };
}

/**
 * Estimate the price change for a yield shift (in decimal, 0.01 = +100bp)
 * using duration + convexity: ΔP/P ≈ −D_mod·Δy + ½·C·Δy²
 */
export function priceChangeEstimate(risk: BondRisk, dy: number) {
  const durationPart = -risk.modified * dy;
  const convexityPart = 0.5 * risk.convexity * dy * dy;
  return { durationPart, convexityPart, totalPct: durationPart + convexityPart };
}

export function bondSteps(b: BondInputs, ytm: number): CalcStep[] {
  const r = bondRisk(b, ytm);
  const c = (b.face * b.couponRate) / b.freq;
  const f = (x: number, n = 4) => x.toFixed(n);
  return [
    { label: 'Coupon per period', formula: 'Face × coupon rate ÷ frequency', substituted: `${b.face} × ${b.couponRate} ÷ ${b.freq}`, value: f(c),
      explain: 'Cash you receive each coupon date.' },
    { label: 'Yield per period', formula: 'YTM ÷ frequency', substituted: `${ytm} ÷ ${b.freq}`, value: f(ytm / b.freq),
      explain: 'The discount rate applied to each period.' },
    { label: 'Dirty price', formula: 'Σ CFₖ / (1 + y/f)^tₖ', value: f(r.dirty),
      explain: 'Add up every future payment, each shrunk by how far in the future it is.' },
    { label: 'Accrued interest', formula: 'Coupon × fraction of period elapsed', value: f(r.accrued),
      explain: 'Interest earned by the seller since the last coupon; the buyer pays it on top of the clean price.' },
    { label: 'Clean price', formula: 'Dirty − accrued', value: f(r.clean), explain: 'The price quoted on screens.' },
    { label: 'Macaulay duration', formula: 'Σ tₖ·PVₖ / Price', value: f(r.macaulay),
      explain: 'Average wait (in years) for your cash, weighted by value.' },
    { label: 'Modified duration', formula: 'Macaulay ÷ (1 + y/f)', substituted: `${f(r.macaulay)} ÷ ${f(1 + ytm / b.freq)}`, value: f(r.modified),
      explain: `If yields rise 1%, the price falls about ${f(r.modified, 2)}%.` },
    { label: 'Convexity', formula: 'Σ CF·p(p+1)/(1+y)^(p+2) / (P·f²)', value: f(r.convexity),
      explain: 'Corrects duration for big moves; positive convexity helps the holder.' },
    { label: 'DV01', formula: 'Modified × Dirty × 0.0001', substituted: `${f(r.modified)} × ${f(r.dirty)} × 0.0001`, value: f(r.dv01, 5),
      explain: 'Dollar loss per 1 basis-point rise in yield, for this face amount.' },
  ];
}

/* ---------------- Day counts & accrued interest from real dates ---------------- */

export type DayCount = '30/360' | 'ACT/ACT' | 'ACT/360' | 'ACT/365';

const MS_DAY = 86_400_000;
export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / MS_DAY);

/** US (NASD) 30/360: every month counts as 30 days, the year as 360. */
export function days30360(a: Date, b: Date): number {
  let d1 = a.getUTCDate(), d2 = b.getUTCDate();
  if (d1 === 31) d1 = 30;
  if (d2 === 31 && d1 >= 30) d2 = 30;
  return 360 * (b.getUTCFullYear() - a.getUTCFullYear()) + 30 * (b.getUTCMonth() - a.getUTCMonth()) + (d2 - d1);
}

/** Generate coupon dates backward from maturity until before settlement. */
export function couponDates(settlement: Date, maturity: Date, freq: number): { prev: Date; next: Date; remaining: number } {
  const months = 12 / freq;
  let next = new Date(maturity);
  let remaining = 1;
  let prev = addMonths(next, -months);
  while (prev > settlement) {
    next = prev;
    prev = addMonths(prev, -months);
    remaining++;
  }
  return { prev, next, remaining };
}

function addMonths(d: Date, m: number): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 1));
  const lastDay = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return x;
}

/**
 * Accrued interest between the last coupon and settlement.
 * Returns the amount and the year-fraction-of-period used.
 */
export function accruedInterest(face: number, couponRate: number, freq: number, settlement: Date, maturity: Date, dc: DayCount = 'ACT/ACT') {
  const { prev, next, remaining } = couponDates(settlement, maturity, freq);
  let num: number, den: number;
  if (dc === '30/360') { num = days30360(prev, settlement); den = 360 / freq; }
  else if (dc === 'ACT/360') { num = daysBetween(prev, settlement); den = 360 / freq; }
  else if (dc === 'ACT/365') { num = daysBetween(prev, settlement); den = 365 / freq; }
  else { num = daysBetween(prev, settlement); den = daysBetween(prev, next); }
  const fraction = num / den;
  return { accrued: ((face * couponRate) / freq) * fraction, fraction, prev, next, remaining, daysAccrued: num, daysInPeriod: den };
}

/** Years to maturity in coupon-period terms, consistent with bondSchedule. */
export function yearsFromDates(settlement: Date, maturity: Date, freq: number, dc: DayCount = 'ACT/ACT') {
  const { fraction, remaining } = accruedInterest(100, 0, freq, settlement, maturity, dc);
  return (remaining - fraction) / freq;
}

/* ---------------- Yield curve helpers ---------------- */

/** Linear interpolation of a yield curve at maturity t (years). */
export function interpCurve(points: { t: number; y: number }[], t: number): number {
  const p = [...points].sort((a, b) => a.t - b.t);
  if (t <= p[0].t) return p[0].y;
  if (t >= p[p.length - 1].t) return p[p.length - 1].y;
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i].t) {
      const w = (t - p[i - 1].t) / (p[i].t - p[i - 1].t);
      return p[i - 1].y + w * (p[i].y - p[i - 1].y);
    }
  }
  return NaN;
}

/** Classify the curve shape from the 3-month, 2-year and 10-year yields (in %). */
export function curveShape(y3m: number | undefined, y2: number, y10: number): { shape: 'normal' | 'flat' | 'inverted' | 'humped'; spread2s10s: number; text: string } {
  const s = y10 - y2;
  let shape: 'normal' | 'flat' | 'inverted' | 'humped';
  if (Math.abs(s) < 0.15) shape = 'flat';
  else if (s < 0) shape = 'inverted';
  else shape = 'normal';
  if (y3m !== undefined && y2 > y3m + 0.15 && y2 > y10 + 0.15) shape = 'humped';
  const text = {
    normal: 'Long-term yields are above short-term ones — the usual shape. Investors demand extra yield for locking money up longer, and markets expect steady growth.',
    flat: 'Short and long yields are about equal. Often a transition phase: markets are unsure whether growth will speed up or slow down.',
    inverted: 'Short-term yields are ABOVE long-term ones. Markets expect the central bank to cut rates in future, typically because growth is expected to slow. Inversions have preceded most US recessions, though with long and variable lags.',
    humped: 'Medium-term yields are the highest. Markets expect rates to rise near term and then fall.',
  }[shape];
  return { shape, spread2s10s: s, text };
}
