/**
 * VALUATION: what is a business worth?
 *
 * DCF (discounted cash flow): a company is worth the cash it will generate in
 * the future, discounted back to today at a rate reflecting its risk (WACC).
 */
import type { CalcStep } from './types';

/**
 * CAPM cost of equity: the return shareholders demand.
 *  re = risk-free rate + beta × equity risk premium
 * Example: 4% + 1.2 × 5% = 10%.
 */
export const capm = (rf: number, beta: number, erp: number) => rf + beta * erp;

export interface WaccInputs {
  /** market value of equity (market cap) */
  equity: number;
  /** market (or book) value of debt */
  debt: number;
  costOfEquity: number;
  /** pre-tax cost of debt (interest rate the company pays) */
  costOfDebt: number;
  taxRate: number;
}

/**
 * Weighted Average Cost of Capital: the blended return required by everyone
 * who funds the company. Debt is cheaper partly because interest is tax-deductible.
 *  WACC = E/(D+E)·re + D/(D+E)·rd·(1 − tax)
 */
export function wacc(w: WaccInputs): number {
  const v = w.equity + w.debt;
  return (w.equity / v) * w.costOfEquity + (w.debt / v) * w.costOfDebt * (1 - w.taxRate);
}

export function waccSteps(w: WaccInputs): CalcStep[] {
  const v = w.equity + w.debt;
  const pct = (x: number) => (x * 100).toFixed(2) + '%';
  return [
    { label: 'Weight of equity', formula: 'E / (D + E)', value: pct(w.equity / v), explain: 'Share of funding from shareholders.' },
    { label: 'Weight of debt', formula: 'D / (D + E)', value: pct(w.debt / v), explain: 'Share of funding from lenders.' },
    { label: 'After-tax cost of debt', formula: 'rd × (1 − tax)', substituted: `${pct(w.costOfDebt)} × (1 − ${pct(w.taxRate)})`, value: pct(w.costOfDebt * (1 - w.taxRate)),
      explain: 'Interest is tax-deductible, so debt effectively costs less.' },
    { label: 'WACC', formula: 'wE·re + wD·rd·(1 − t)', value: pct(wacc(w)), explain: 'The hurdle rate the business must beat to create value.' },
  ];
}

export interface DcfInputs {
  /** last full-year revenue */
  revenue: number;
  /** revenue growth for each projected year, e.g. [0.08, 0.07, 0.06, 0.05, 0.04] */
  growth: number[];
  /** operating (EBIT) margin, as fraction of revenue */
  ebitMargin: number;
  taxRate: number;
  /** depreciation & amortisation as % of revenue (non-cash expense added back) */
  daPct: number;
  /** capital expenditure as % of revenue (cash spent on equipment/buildings) */
  capexPct: number;
  /** net working capital as % of the CHANGE in revenue (cash tied up as the business grows) */
  nwcPct: number;
  wacc: number;
  /** perpetual growth rate after the forecast (should be ≤ long-run GDP growth, ~2–3%) */
  terminalGrowth: number;
  /** total debt minus cash */
  netDebt: number;
  shares: number;
  /** discount mid-year (cash arrives through the year) instead of year-end */
  midYear?: boolean;
}

export interface DcfYear {
  year: number; revenue: number; ebit: number; nopat: number; da: number; capex: number; dNwc: number; fcf: number; discountFactor: number; pv: number;
}

/**
 * Free Cash Flow to the Firm each year:
 *   FCFF = EBIT × (1 − tax) + D&A − CapEx − ΔNWC
 * Terminal value (Gordon growth): TV = FCF_N × (1 + g) / (WACC − g)
 * Enterprise value = Σ PV(FCF) + PV(TV);  Equity = EV − net debt.
 */
export function dcf(inp: DcfInputs) {
  const years: DcfYear[] = [];
  let rev = inp.revenue;
  for (let i = 0; i < inp.growth.length; i++) {
    const prevRev = rev;
    rev = rev * (1 + inp.growth[i]);
    const ebit = rev * inp.ebitMargin;
    const nopat = ebit * (1 - inp.taxRate);
    const da = rev * inp.daPct;
    const capex = rev * inp.capexPct;
    const dNwc = (rev - prevRev) * inp.nwcPct;
    const fcf = nopat + da - capex - dNwc;
    const t = inp.midYear ? i + 0.5 : i + 1;
    const discountFactor = 1 / (1 + inp.wacc) ** t;
    years.push({ year: i + 1, revenue: rev, ebit, nopat, da, capex, dNwc, fcf, discountFactor, pv: fcf * discountFactor });
  }
  const last = years[years.length - 1];
  const N = years.length;
  const valid = inp.wacc > inp.terminalGrowth;
  const terminalValue = valid ? (last.fcf * (1 + inp.terminalGrowth)) / (inp.wacc - inp.terminalGrowth) : NaN;
  const pvTerminal = terminalValue / (1 + inp.wacc) ** N;
  const sumPv = years.reduce((s, y) => s + y.pv, 0);
  const ev = sumPv + pvTerminal;
  const equity = ev - inp.netDebt;
  return {
    years, terminalValue, pvTerminal, sumPv, enterpriseValue: ev, equityValue: equity,
    perShare: equity / inp.shares,
    /** share of value coming from the terminal value — above ~75% means the result rests heavily on far-future assumptions */
    terminalShare: pvTerminal / ev,
    valid,
  };
}

/** Sensitivity grid: per-share value for each (WACC, terminal growth) pair. */
export function dcfSensitivity(inp: DcfInputs, waccs: number[], growths: number[]): number[][] {
  return waccs.map((w) => growths.map((g) => (w > g ? dcf({ ...inp, wacc: w, terminalGrowth: g }).perShare : NaN)));
}

/**
 * DIVIDEND DISCOUNT MODEL (Gordon growth)
 *  Value = D1 / (r − g), where D1 = next year's dividend = D0 × (1 + g)
 * Works for mature companies with steady dividends. Requires r > g.
 */
export function gordonGrowth(d0: number, r: number, g: number) {
  const d1 = d0 * (1 + g);
  return { d1, value: r > g ? d1 / (r - g) : NaN };
}

/**
 * Two-stage DDM: dividends grow at g1 for n years, then g2 forever.
 */
export function twoStageDdm(d0: number, r: number, g1: number, n: number, g2: number) {
  const rows: { year: number; dividend: number; pv: number }[] = [];
  let d = d0;
  let pvSum = 0;
  for (let t = 1; t <= n; t++) {
    d = d * (1 + g1);
    const pv = d / (1 + r) ** t;
    pvSum += pv;
    rows.push({ year: t, dividend: d, pv });
  }
  const terminal = r > g2 ? (d * (1 + g2)) / (r - g2) : NaN;
  const pvTerminal = terminal / (1 + r) ** n;
  return { rows, pvDividends: pvSum, terminal, pvTerminal, value: pvSum + pvTerminal };
}

/**
 * COMPARABLE MULTIPLES: value a company by applying peers' valuation ratios.
 * e.g. if peers trade at a median 20× earnings and our EPS is $5 → $100/share.
 */
export function median(xs: number[]): number {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function impliedFromMultiples(opts: {
  peerPE: number[]; peerEvEbitda: number[]; peerPS: number[];
  eps: number; ebitda: number; revenuePerShare: number; netDebt: number; shares: number;
}) {
  const pe = median(opts.peerPE), evE = median(opts.peerEvEbitda), ps = median(opts.peerPS);
  return {
    medianPE: pe, medianEvEbitda: evE, medianPS: ps,
    fromPE: pe * opts.eps,
    fromEvEbitda: (evE * opts.ebitda - opts.netDebt) / opts.shares,
    fromPS: ps * opts.revenuePerShare,
  };
}
