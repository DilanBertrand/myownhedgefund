/**
 * TIME VALUE OF MONEY
 * A dollar today is worth more than a dollar tomorrow because today's dollar
 * can earn interest. All rates are per PERIOD here (annual rate / periods per year).
 */

/** Future value of a lump sum and/or regular payments. */
export function fv(rate: number, nper: number, pmt: number, pv: number): number {
  if (rate === 0) return pv + pmt * nper;
  const g = (1 + rate) ** nper;
  return pv * g + (pmt * (g - 1)) / rate;
}

/** Present value: what a future amount (and/or payments) is worth today. */
export function pv(rate: number, nper: number, pmt: number, fvAmt: number): number {
  if (rate === 0) return fvAmt + pmt * nper;
  const g = (1 + rate) ** nper;
  return fvAmt / g + (pmt * (1 - 1 / g)) / rate;
}

/**
 * Loan payment: fixed payment that repays principal `pvAmt` over `nper` periods.
 * PMT = P·r / (1 − (1 + r)^−n). Example: $300,000 at 6%/yr for 30 years, monthly
 * → r = 0.005, n = 360 → $1,798.65 per month.
 */
export function pmt(rate: number, nper: number, pvAmt: number, fvAmt = 0): number {
  if (rate === 0) return (pvAmt - fvAmt) / nper;
  const g = (1 + rate) ** nper;
  return ((pvAmt * g - fvAmt) * rate) / (g - 1);
}

/** Number of periods needed to repay `pvAmt` with payment `payment`. */
export function nper(rate: number, payment: number, pvAmt: number): number {
  if (rate === 0) return pvAmt / payment;
  if (payment <= pvAmt * rate) return Infinity; // payment doesn't even cover interest
  return -Math.log(1 - (pvAmt * rate) / payment) / Math.log(1 + rate);
}

/** Solve for the per-period rate given payment, PV and periods (loan). */
export function rateFor(nperV: number, payment: number, pvAmt: number): number {
  let lo = 1e-9, hi = 1;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (pmt(mid, nperV, pvAmt) > payment) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

export interface AmortRow { period: number; payment: number; interest: number; principal: number; balance: number }

/** Amortisation schedule: how each payment splits between interest and principal. */
export function amortization(principal: number, rate: number, n: number, extra = 0): AmortRow[] {
  const pay = pmt(rate, n, principal);
  const rows: AmortRow[] = [];
  let bal = principal;
  for (let k = 1; k <= n && bal > 1e-8; k++) {
    const interest = bal * rate;
    let princ = pay - interest + extra;
    if (princ > bal) princ = bal;
    bal -= princ;
    rows.push({ period: k, payment: interest + princ, interest, principal: princ, balance: Math.max(bal, 0) });
  }
  return rows;
}

/** Net present value of cash flows at times 0,1,2,... */
export const npv = (rate: number, flows: number[]) => flows.reduce((s, cf, t) => s + cf / (1 + rate) ** t, 0);

/** Internal rate of return: the rate where NPV = 0 (bisection). */
export function irr(flows: number[]): number {
  let lo = -0.99, hi = 10;
  const f = (r: number) => npv(r, flows);
  if (f(lo) * f(hi) > 0) return NaN;
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

/** Effective annual rate from a nominal rate compounded m times a year. */
export const effectiveAnnualRate = (nominal: number, m: number) => (1 + nominal / m) ** m - 1;
