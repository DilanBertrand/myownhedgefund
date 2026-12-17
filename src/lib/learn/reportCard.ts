/**
 * "Report card" for a stock: turns raw numbers into plain-English judgements.
 * These are rules of thumb that describe how a company COMPARES to typical
 * companies — they are not buy/sell recommendations.
 */
import type { Metrics } from '../data/types';

export type Tone = 'good' | 'ok' | 'warn' | 'na';
export interface Card { key: string; title: string; value: string; tone: Tone; label: string; text: string; info?: string; /** 0–1 fill for the little meter (higher = more of the thing) */ meter: number }

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
const money = (x: number) => (x >= 1e12 ? `$${(x / 1e12).toFixed(2)}T` : x >= 1e9 ? `$${(x / 1e9).toFixed(1)}B` : `$${(x / 1e6).toFixed(0)}M`);

const fill = (x: number, full: number) => Math.max(0, Math.min(1, x / full));

export function reportCard(m: Metrics): Card[] {
  const out: Card[] = [];

  // SIZE — bigger companies are usually steadier, smaller ones can grow faster but swing more.
  if (isNum(m.marketCap) && m.marketCap > 0) {
    const mc = m.marketCap * (m.marketCap < 1e7 ? 1e6 : 1); // some providers report in millions
    const big = mc >= 2e11, mid = mc >= 1e10, small = mc >= 2e9;
    out.push({ key: 'size', title: 'Company size', value: money(mc), info: 'market-cap', tone: 'ok', meter: fill(Math.log10(mc) - 8, 4),
      label: big ? 'Mega / large company' : mid ? 'Large company' : small ? 'Mid-size company' : 'Small company',
      text: big || mid ? 'Big, established companies tend to move more slowly and be steadier.' : 'Smaller companies can grow faster but usually have bigger price swings.' });
  }

  // VALUATION — P/E: how many dollars you pay for $1 of yearly profit.
  if (isNum(m.pe)) {
    if (m.pe <= 0) out.push({ key: 'val', title: 'Price vs profit (P/E)', value: 'No profit', info: 'pe', tone: 'warn', meter: 0.05, label: 'Not profitable', text: 'The company lost money over the last year, so a P/E ratio can\'t be used. Look at sales growth instead.' });
    else out.push({ key: 'val', title: 'Price vs profit (P/E)', value: `${m.pe.toFixed(1)}×`, info: 'pe',
      tone: m.pe < 15 ? 'good' : m.pe < 28 ? 'ok' : 'warn', meter: fill(m.pe, 50),
      label: m.pe < 15 ? 'Cheaper side' : m.pe < 28 ? 'Around the market average' : m.pe < 45 ? 'Pricey' : 'Very pricey',
      text: `You pay $${m.pe.toFixed(0)} for every $1 of yearly profit. The overall US market has typically traded around 16–22×. ${m.pe >= 28 ? 'A high number means investors expect strong growth — it can disappoint if growth slows.' : 'Check peers in the same industry before calling it cheap.'}` });
  }

  // GROWTH — year-over-year sales growth.
  if (isNum(m.revenueGrowth)) {
    const g = m.revenueGrowth;
    out.push({ key: 'growth', title: 'Sales growth (last year)', value: pct(g, 1), info: 'yoy',
      tone: g > 0.05 ? 'good' : g >= 0 ? 'ok' : 'warn', meter: fill(g + 0.1, 0.4),
      label: g > 0.15 ? 'Growing fast' : g > 0.05 ? 'Growing steadily' : g >= 0 ? 'Barely growing' : 'Shrinking',
      text: g >= 0 ? `Sales grew ${pct(g, 1)} versus a year ago. Growth is what eventually drives the share price, so look for it to continue.` : `Sales fell ${pct(-g, 1)} versus a year ago. Find out whether it's temporary (a bad year) or a lasting decline.` });
  }

  // PROFITABILITY — net margin: cents kept as profit from each $1 of sales.
  if (isNum(m.netMargin)) {
    const n = m.netMargin;
    out.push({ key: 'margin', title: 'Profit per $1 of sales', value: `${Math.round(n * 100)}¢`, info: 'net-margin',
      tone: n > 0.1 ? 'good' : n > 0 ? 'ok' : 'warn', meter: fill(n + 0.05, 0.35),
      label: n > 0.2 ? 'Highly profitable' : n > 0.1 ? 'Healthy profits' : n > 0 ? 'Thin profits' : 'Losing money',
      text: n > 0 ? `For every $1 it sells, it keeps about ${Math.round(n * 100)}¢ as profit after all costs and taxes.${isNum(m.roe) ? ` It earns ${pct(m.roe)} a year on shareholders' money (return on equity).` : ''}` : 'It spends more than it earns. That is fine for young growing companies, risky for mature ones.' });
  }

  // FINANCIAL HEALTH — debt compared with shareholders' equity.
  if (isNum(m.debtToEquity)) {
    const d = m.debtToEquity > 20 ? m.debtToEquity / 100 : m.debtToEquity; // some feeds give percent
    out.push({ key: 'debt', title: 'Debt load', value: `${d.toFixed(2)}×`, info: 'debt-to-equity',
      tone: d < 0.6 ? 'good' : d < 1.5 ? 'ok' : 'warn', meter: fill(d, 3),
      label: d < 0.6 ? 'Low debt' : d < 1.5 ? 'Moderate debt' : 'High debt',
      text: `It owes about $${d.toFixed(2)} for every $1 of shareholder equity. ${d >= 1.5 ? 'A lot of debt makes a company fragile if profits drop or interest rates rise (banks and utilities normally carry more).' : 'Debt is not a worry on this measure.'}` });
  }

  // INCOME — dividend yield.
  if (isNum(m.dividendYield)) {
    const y = m.dividendYield;
    out.push({ key: 'div', title: 'Dividend income', value: y > 0.0005 ? pct(y, 2) : 'None', info: 'dividend-yield', tone: 'ok', meter: fill(y, 0.06),
      label: y > 0.04 ? 'High yield' : y > 0.015 ? 'Pays a dividend' : y > 0.0005 ? 'Small dividend' : 'No dividend',
      text: y > 0.0005 ? `Holding $10,000 of shares would pay roughly $${Math.round(y * 10000)} a year in dividends. ${y > 0.05 ? 'A very high yield can be a warning that the price has fallen or the payout may be cut.' : ''}` : 'It keeps its profits to reinvest rather than paying them out.' });
  }
  return out;
}

/** Where today's price sits inside the 52-week range: 0 = at the low, 1 = at the high. */
export function rangePosition(price?: number, low?: number, high?: number): number | undefined {
  if (!isNum(price) || !isNum(low) || !isNum(high) || high <= low) return undefined;
  return Math.min(1, Math.max(0, (price - low) / (high - low)));
}
