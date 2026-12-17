/**
 * Pull the starting assumptions for the valuation models out of the company's
 * statements. Every number here is just a default the user can overwrite.
 */
import { useData } from '../../lib/data/useData';
import { getFinancials, getMetrics, getQuote, getProfile } from '../../lib/data/market';
import { isNum } from '../../lib/format';
import type { Financials, Meta, Metrics, Profile, Quote, Sourced } from '../../lib/data/types';

export interface Base {
  price?: number;
  revenue: number;
  ebitMargin: number;
  taxRate: number;
  daPct: number;
  capexPct: number;
  revCagr?: number;
  totalDebt: number;
  cash: number;
  netDebt: number;
  shares: number;
  marketCap: number;
  beta: number;
  costOfDebt: number;
  ebitda?: number;
  eps?: number;
  dividendPerShare?: number;
  payoutRatio?: number;
  roe?: number;
  name: string;
}

const avg = (xs: (number | undefined)[]) => { const v = xs.filter(isNum); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };
const clampN = (x: number | undefined, lo: number, hi: number, def: number) => (isNum(x) ? Math.min(hi, Math.max(lo, x)) : def);

export function deriveBase(f: Financials, m: Metrics, q?: Quote, p?: Profile): Base {
  const inc = f.income.slice(0, 3), bal = f.balance[0]?.items ?? {}, cf = f.cashflow.slice(0, 3);
  const rev0 = inc[0]?.items.revenue ?? m.revenue ?? 0;
  // Average the last three years so one unusual year doesn't dominate.
  const ebitMargin = clampN(avg(inc.map((x) => (isNum(x.items.operatingIncome) && x.items.revenue ? x.items.operatingIncome / x.items.revenue : undefined))), -0.5, 0.7, 0.15);
  const taxRate = clampN(avg(inc.map((x) => (isNum(x.items.incomeTax) && x.items.pretaxIncome && x.items.pretaxIncome > 0 ? x.items.incomeTax / x.items.pretaxIncome : undefined))), 0.05, 0.35, 0.21);
  const daPct = clampN(avg(cf.map((x, i) => (isNum(x.items.da) && inc[i]?.items.revenue ? x.items.da / inc[i].items.revenue! : undefined))), 0, 0.3, 0.04);
  const capexPct = clampN(avg(cf.map((x, i) => (isNum(x.items.capex) && inc[i]?.items.revenue ? Math.abs(x.items.capex) / inc[i].items.revenue! : undefined))), 0, 0.4, 0.05);
  const n = f.income.length;
  const oldest = f.income[Math.min(n - 1, 5)];
  const yrs = oldest ? (Date.parse(f.income[0].date) - Date.parse(oldest.date)) / (365.25 * 864e5) : 0;
  const revCagr = oldest && yrs >= 1 && oldest.items.revenue && rev0 > 0 ? (rev0 / oldest.items.revenue) ** (1 / yrs) - 1 : undefined;
  const totalDebt = bal.totalDebt ?? ((bal.shortTermDebt ?? 0) + (bal.longTermDebt ?? 0));
  const cash = (bal.cash ?? 0) + (bal.shortTermInvestments ?? 0);
  const price = q?.price ?? m.price;
  const shares = inc[0]?.items.sharesDiluted ?? p?.sharesOutstanding ?? (m.marketCap && price ? m.marketCap / price : 1);
  const marketCap = m.marketCap ?? p?.marketCap ?? (price ? price * shares : 0);
  const interest = Math.abs(inc[0]?.items.interestExpense ?? 0);
  const costOfDebt = clampN(totalDebt > 0 ? interest / totalDebt : undefined, 0.02, 0.12, 0.05);
  const divPaid = Math.abs(f.cashflow[0]?.items.dividendsPaid ?? 0);
  return {
    price, revenue: rev0, ebitMargin, taxRate, daPct, capexPct, revCagr, totalDebt, cash, netDebt: totalDebt - cash, shares, marketCap,
    beta: clampN(m.beta, 0.3, 2.5, 1), costOfDebt,
    ebitda: inc[0]?.items.ebitda ?? m.ebitda,
    eps: inc[0]?.items.epsDiluted ?? m.eps,
    dividendPerShare: m.dividendPerShare ?? (divPaid && shares ? divPaid / shares : undefined) ?? (isNum(m.dividendYield) && price ? m.dividendYield * price : undefined),
    payoutRatio: m.payoutRatio,
    roe: m.roe,
    name: p?.name ?? m.name ?? f.symbol,
  };
}

/** Load everything a valuation screen needs. */
export function useBase(symbol: string | null) {
  const on = !!symbol;
  const fin = useData(on ? `fin:${symbol}:annual` : null, () => getFinancials(symbol!, 'annual'), { maxAgeMs: 6 * 3_600_000 });
  const met = useData(on ? `metrics:${symbol}` : null, () => getMetrics(symbol!), { maxAgeMs: 3_600_000 });
  const q = useData(on ? `quote:equity:${symbol}` : null, () => getQuote({ symbol: symbol!, kind: 'equity' }), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const prof = useData(on ? `profile:${symbol}` : null, () => getProfile(symbol!), { maxAgeMs: 3_600_000 });
  const ready = fin.data && met.data;
  const base = ready ? deriveBase(fin.data!.data, met.data!.data, q.data?.data, prof.data?.data) : undefined;
  const metas: Meta[] = [fin.data?.meta, met.data?.meta, q.data?.meta].filter(Boolean) as Meta[];
  const anyDemo = metas.some((m) => m.demo);
  return { base, fin, met, q, prof, metas, anyDemo, loading: !ready && !(fin.error && met.error), error: fin.error ?? met.error, reload: () => { fin.reload(); met.reload(); } };
}

export type { Sourced };
