#!/usr/bin/env node
/**
 * Builds the OFFLINE MARKET SNAPSHOT: real end-of-day data saved as small JSON
 * files inside the website, so the app has real numbers with no API keys and
 * with no internet (after "Save for offline").
 *
 * Runs on GitHub's build server before every deploy and once a day on a
 * schedule. Uses only free sources that need no key:
 *   - Stock & ETF daily prices ...... stockanalysis.com (fallback: CNBC)
 *   - Valuation figures (P/E, yield)  CNBC delayed quotes
 *   - Financial statements .......... SEC EDGAR XBRL "company facts" (official)
 *   - Crypto daily prices ........... Binance public market-data mirror
 *   - Currency rates ................ ECB via Frankfurter
 *   - Treasury yield curves ......... US Treasury (official CSV)
 *   - Economic series ............... DBnomics (BLS, Fed, BEA mirrors)
 *   - Headlines ..................... Google News RSS
 *
 * It never fails the build: anything that cannot be fetched is skipped and the
 * app falls back to the next source (saved copy → DEMO, clearly labelled).
 *
 * Usage: node scripts/snapshot.mjs [outDir=public/snapshot] [--quick]
 */
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) ?? join(ROOT, 'public', 'snapshot');
const QUICK = process.argv.includes('--quick');
const UA_BROWSER = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
// SEC asks automated clients to identify themselves. No personal details here.
const UA_SEC = 'TerminalEduSnapshot/1.0 (open-source educational app; daily snapshot)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[snapshot]', ...a);
const stats = {};
const tally = (k, ok) => { stats[k] ??= { ok: 0, fail: 0 }; stats[k][ok ? 'ok' : 'fail']++; };

async function get(url, { ua = UA_BROWSER, text = false, timeout = 20000, tries = 2 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': ua, Accept: text ? '*/*' : 'application/json,*/*' }, signal: AbortSignal.timeout(timeout) });
      if (res.status === 429 || res.status >= 500) { last = new Error(`HTTP ${res.status}`); await sleep(1500 * (i + 1)); continue; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return text ? await res.text() : await res.json();
    } catch (e) { last = e; if (i < tries - 1) await sleep(800); }
  }
  throw last;
}

/** Run fn over items with limited concurrency and a pause between starts. */
async function pool(items, n, gapMs, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const k = i++;
      try { out[k] = await fn(items[k], k); } catch (e) { out[k] = undefined; }
      if (gapMs) await sleep(gapMs);
    }
  }));
  return out;
}

const files = [];
async function save(rel, data) {
  const p = join(OUT, rel);
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, JSON.stringify(data));
  files.push(rel);
}

const r2 = (x) => (x == null || !Number.isFinite(+x) ? null : +(+x).toFixed(Math.abs(+x) < 1 ? 6 : Math.abs(+x) < 10 ? 4 : 2));
const day = (ms) => Math.round(ms / 86_400_000);
const fname = (sym) => sym.replace(/[^A-Za-z0-9.-]/g, '_');

/* --------------------------- Universe (from the app) --------------------------- */

async function universe() {
  const src = await readFile(join(ROOT, 'src/lib/data/universe.ts'), 'utf8');
  const block = (name) => {
    const m = src.match(new RegExp(`const ${name}[^=]*=\\s*\\[([\\s\\S]*?)\\n\\];`));
    return m ? [...m[1].matchAll(/\['([^']+)',\s*'((?:[^'\\]|\\.)*)'(?:,\s*'([^']+)')?\]|\['([^']+)',\s*"([^"]+)"(?:,\s*'([^']+)')?\]/g)].map((x) => ({ symbol: x[1] ?? x[4], name: x[2] ?? x[5], sector: x[3] ?? x[6] })) : [];
  };
  const extra = (await readFile(join(ROOT, 'snapshot-extra.txt'), 'utf8').catch(() => ''))
    .replace(/#.*$/gm, '').split(/[\s,]+/).map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z][A-Z0-9.]{0,9}$/.test(s));
  const eq = block('EQ');
  const etf = block('ETF');
  for (const s of extra) if (!eq.some((e) => e.symbol === s) && !etf.some((e) => e.symbol === s)) eq.push({ symbol: s, name: s });
  return { eq, etf, crypto: block('CRYPTO') };
}

/* --------------------------- Equity & ETF prices --------------------------- */

async function stockanalysis(sym, isEtf) {
  const s = sym.toLowerCase();
  const j = await get(`https://stockanalysis.com/api/symbol/${isEtf ? 'e' : 's'}/${encodeURIComponent(s)}/history?period=daily&range=5Y`);
  const rows = Array.isArray(j?.data) ? j.data : Array.isArray(j?.data?.data) ? j.data.data : [];
  const bars = rows.map((r) => ({ t: Date.parse(r.t), o: +r.o, h: +r.h, l: +r.l, c: +r.c, v: +(r.v ?? 0) }))
    .filter((b) => Number.isFinite(b.t) && Number.isFinite(b.c) && b.c > 0).sort((a, b) => a.t - b.t);
  if (bars.length < 20) throw new Error('too few rows');
  return bars;
}

async function cnbcBars(sym) {
  const j = await get(`https://ts-api.cnbc.com/harmony/app/charts/5Y.json?symbol=${encodeURIComponent(sym)}`);
  const bars = (j?.barData?.priceBars ?? []).map((b) => ({ t: +b.tradeTimeinMills, o: +b.open, h: +b.high, l: +b.low, c: +b.close, v: +(b.volume ?? 0) }))
    .filter((b) => Number.isFinite(b.t) && b.c > 0).sort((a, b) => a.t - b.t);
  if (bars.length < 20) throw new Error('too few rows');
  return bars;
}

function packBars(sym, src, bars) {
  const t = bars.map((b) => day(b.t));
  return { s: sym, src, t0: t[0], dt: t.map((x, i) => (i ? x - t[i - 1] : 0)), o: bars.map((b) => r2(b.o)), h: bars.map((b) => r2(b.h)), l: bars.map((b) => r2(b.l)), c: bars.map((b) => r2(b.c)), v: bars.map((b) => Math.round(b.v || 0)) };
}

/* --------------------------- CNBC quote figures --------------------------- */

const pnum = (x) => {
  if (x == null) return undefined;
  const s = String(x).replace(/[,$%\s]/g, '');
  const m = s.match(/^(-?[\d.]+)([KMBT])?$/i);
  if (!m) return undefined;
  const mult = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] ?? '').toUpperCase()] ?? 1;
  const v = +m[1] * mult;
  return Number.isFinite(v) ? v : undefined;
};

async function cnbcQuotes(symbols) {
  const out = {};
  for (let i = 0; i < symbols.length; i += 20) {
    const batch = symbols.slice(i, i + 20);
    try {
      const j = await get(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(batch.join('|'))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
      const qs = j?.FormattedQuoteResult?.FormattedQuote ?? [];
      if (i === 0 && qs[0]) log('CNBC quote fields:', Object.keys(qs[0]).join(','));
      for (const q of [].concat(qs)) {
        if (!q?.symbol) continue;
        const f = q.FundamentalData ?? {};
        const pick = (...ks) => { for (const k of ks) { const v = pnum(q[k] ?? f[k]); if (v !== undefined) return v; } return undefined; };
        const dy = pick('dividendyield', 'yield', 'DIV_YIELD');
        out[q.symbol] = {
          name: q.name, exchange: q.exchange, currency: q.currencyCode,
          price: pick('last'), marketCap: pick('mktcapView', 'mktcap', 'MKTCAP'), pe: pick('pe', 'PE', 'peratio'), forwardPe: pick('fpe', 'FPE'),
          eps: pick('eps', 'EPS'), beta: pick('beta', 'BETA'), dividendYield: dy !== undefined ? dy / 100 : undefined, dividendPerShare: pick('dividend', 'DIVIDEND'),
          high52: pick('yrhiprice', 'yrhi'), low52: pick('yrloprice', 'yrlo'), sharesOutstanding: pick('sharesout', 'SHARESOUT'),
        };
        tally('cnbc-quote', true);
      }
    } catch (e) { log('CNBC quote batch failed:', e.message); tally('cnbc-quote', false); }
    await sleep(400);
  }
  return out;
}

/* --------------------------- SEC EDGAR fundamentals --------------------------- */

/**
 * SEC company number (CIK) for a ticker, via SEC's own search. Only an exact ticker match is accepted
 * (SEC lists tickers as one comma-separated string, e.g. "ORCL, ORCL-PD"); a wrong company is worse
 * than none, so there is no "first result" fallback. Tries the ticker, then the company name.
 */
async function cikFor(sym, name) {
  const norm = (t) => String(t ?? '').toUpperCase().replace(/[.-]/g, '').trim();
  const want = norm(sym);
  const tickers = (h) => [].concat(h?._source?.tickers ?? h?._source?.ticker ?? []).flatMap((t) => String(t).split(/[,\s]+/)).filter(Boolean);
  for (const q of [sym.replace('.', '-'), name].filter(Boolean)) {
    const j = await get(`https://efts.sec.gov/LATEST/search-index?keysTyped=${encodeURIComponent(q)}`, { ua: UA_SEC }).catch(() => undefined);
    const exact = (j?.hits?.hits ?? []).find((h) => tickers(h).some((t) => norm(t) === want));
    if (exact) return String(exact._id).padStart(10, '0');
  }
  return undefined;
}

/** Old SEC filer numbers for companies that moved to a new holding company (ticker now on a new CIK). */
const PREDECESSOR = { XOM: '0000034088' }; // Exxon Mobil Corp → ExxonMobil Holdings Corp (2026)

/** Merge two companies' us-gaap facts tag by tag (both kept; factsOf picks the latest filing per period). */
function mergeFacts(older, newer) {
  const out = { ...older };
  for (const [tag, c] of Object.entries(newer)) {
    if (!out[tag]) { out[tag] = c; continue; }
    const units = { ...out[tag].units };
    for (const [u, arr] of Object.entries(c.units ?? {})) units[u] = [...(units[u] ?? []), ...arr];
    out[tag] = { ...out[tag], units };
  }
  return out;
}

const DUR = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'RevenuesNetOfInterestExpense'],
  costOfRevenue: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold'],
  grossProfit: ['GrossProfit'],
  rnd: ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
  sga: ['SellingGeneralAndAdministrativeExpense'],
  operatingIncome: ['OperatingIncomeLoss'],
  interestExpense: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt'],
  pretaxIncome: ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],
  incomeTax: ['IncomeTaxExpenseBenefit'],
  netIncome: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
  da: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'Depreciation'],
  eps: ['EarningsPerShareBasic'],
  epsDiluted: ['EarningsPerShareDiluted'],
  sharesDiluted: ['WeightedAverageNumberOfDilutedSharesOutstanding'],
  operatingCashFlow: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capexPaid: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
  dividendsPaidPos: ['PaymentsOfDividends', 'PaymentsOfDividendsCommonStock'],
  buybacksPos: ['PaymentsForRepurchaseOfCommonStock'],
  sbc: ['ShareBasedCompensation', 'AllocatedShareBasedCompensationExpense'],
  dps: ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'],
};
const INST = {
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
  shortTermInvestments: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
  receivables: ['AccountsReceivableNetCurrent'],
  inventory: ['InventoryNet'],
  currentAssets: ['AssetsCurrent'],
  ppe: ['PropertyPlantAndEquipmentNet'],
  goodwill: ['Goodwill'],
  totalAssets: ['Assets'],
  currentLiabilities: ['LiabilitiesCurrent'],
  shortTermDebt: ['LongTermDebtCurrent', 'DebtCurrent', 'ShortTermBorrowings', 'CommercialPaper'],
  longTermDebt: ['LongTermDebtNoncurrent', 'LongTermDebt', 'LongTermDebtAndCapitalLeaseObligations'],
  totalLiabilities: ['Liabilities'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  retainedEarnings: ['RetainedEarningsAccumulatedDeficit'],
};

const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/** Facts of one concept, deduplicated by period (latest filing wins). */
function factsOf(gaap, tag) {
  const c = gaap?.[tag]; if (!c) return [];
  const unit = c.units?.USD ?? c.units?.['USD/shares'] ?? c.units?.shares ?? Object.values(c.units ?? {})[0] ?? [];
  const by = new Map(), inK = new Set();
  for (const f of unit) {
    if (!/^10-[KQ]/.test(f.form ?? '')) continue;
    const k = `${f.start ?? ''}|${f.end}`;
    if (/^10-K/.test(f.form)) inK.add(k);
    const prev = by.get(k);
    if (!prev || (f.filed ?? '') > (prev.filed ?? '')) by.set(k, f);
  }
  // inAnnual: this exact period appeared in an annual report (some firms repeat full years in later 10-Qs).
  return [...by.entries()].map(([k, f]) => ({ ...f, inAnnual: inK.has(k) }));
}

/** Concepts that are not sums over time (an average share count), so they cannot be split by subtraction. */
const NOT_ADDITIVE = new Set(['sharesDiluted']);

/**
 * Period→value maps for one concept, merged across all of its tags.
 * Companies switch tags over the years (e.g. "Revenues" ↔ "RevenueFromContract…"), so taking only
 * the first tag with any data can leave a series that silently stops years ago. Tags whose data is
 * recent are preferred (in list order); older tags only fill periods the recent ones lack.
 * Full years come only from periods filed in an annual report (10-K): some 10-Qs also file trailing-12-month numbers.
 * Cash-flow items in 10-Qs are year-to-date (6 and 9 months), so Q2/Q3/Q4 are derived by subtraction.
 */
function durationSeries(gaap, tags, key) {
  const per = tags.map((t, i) => ({ i, f: factsOf(gaap, t).filter((x) => x.start && x.end) })).filter((x) => x.f.length);
  const annual = new Map(), quarter = new Map(), ytd6 = new Map(), ytd9 = new Map();
  if (!per.length) return { annual, quarter };
  const lastEnd = (x) => x.f.reduce((m, f) => (f.end > m ? f.end : m), '');
  const newest = per.reduce((m, x) => (lastEnd(x) > m ? lastEnd(x) : m), '');
  const recent = (x) => days(lastEnd(x), newest) <= 120;
  const ordered = [...per.filter(recent), ...per.filter((x) => !recent(x))];
  const put = (m, k, v) => { if (!m.has(k)) m.set(k, v); };
  for (const { f } of ordered) {
    for (const x of f) {
      const d = days(x.start, x.end), v = { v: x.val, start: x.start };
      if (d > 340 && d < 390) { if (x.inAnnual) put(annual, x.end, v); }
      else if (d > 80 && d < 100) put(quarter, x.end, v);
      else if (d > 170 && d < 200) put(ytd6, x.end, v);
      else if (d > 260 && d < 290) put(ytd9, x.end, v);
    }
  }
  if (!NOT_ADDITIVE.has(key)) {
    const sameStart = (m, start) => { for (const [e, x] of m) if (Math.abs(days(x.start, start)) <= 7) return [e, x]; return undefined; };
    const derive = (big, small) => {
      for (const [end, b] of big) {
        if ([...quarter.keys()].some((e) => Math.abs(days(e, end)) <= 7)) continue;
        const s = sameStart(small, b.start);
        if (s && days(s[0], end) > 70 && days(s[0], end) < 110) quarter.set(end, { v: b.v - s[1].v, start: s[0] });
      }
    };
    const q1s = new Map([...quarter].map(([e, x]) => [e, x]));
    derive(ytd6, q1s);      // Q2 = first half − Q1
    derive(ytd9, ytd6);     // Q3 = nine months − first half
    derive(annual, ytd9);   // Q4 = full year − nine months
    // Fallback for Q4: full year minus three filed quarters.
    for (const [end, a] of annual) {
      if ([...quarter.keys()].some((e) => Math.abs(days(e, end)) <= 7)) continue;
      const qs = [...quarter.entries()].filter(([e, q]) => q.start >= a.start && e < end);
      if (qs.length === 3) quarter.set(end, { v: a.v - qs.reduce((s, [, q]) => s + q.v, 0), start: '' });
    }
  }
  return { annual, quarter };
}
/** Date→value for one balance-sheet item, merged across its tags (recent tags first, as for durations). */
function instantSeries(gaap, tags) {
  const per = tags.map((t) => factsOf(gaap, t).filter((x) => !x.start && x.end)).filter((f) => f.length);
  const out = new Map();
  if (!per.length) return out;
  const lastEnd = (f) => f.reduce((m, x) => (x.end > m ? x.end : m), '');
  const newest = per.reduce((m, f) => (lastEnd(f) > m ? lastEnd(f) : m), '');
  const recent = (f) => days(lastEnd(f), newest) <= 120;
  for (const f of [...per.filter(recent), ...per.filter((f) => !recent(f))]) for (const x of f) if (!out.has(x.end)) out.set(x.end, x.val);
  return out;
}

function buildFinancials(sym, gaap, period) {
  const dur = Object.fromEntries(Object.entries(DUR).map(([k, tags]) => [k, durationSeries(gaap, tags, k)]));
  const inst = Object.fromEntries(Object.entries(INST).map(([k, tags]) => [k, instantSeries(gaap, tags)]));
  const pick = period === 'annual' ? 'annual' : 'quarter';
  // Anchor on the series with the most recent period (net income, revenue or operating cash flow).
  const latest = (s) => [...s[pick].keys()].sort().pop() ?? '';
  const anchor = [dur.netIncome, dur.revenue, dur.operatingCashFlow].filter((s) => s[pick].size).sort((a, b) => (latest(b) > latest(a) ? 1 : latest(b) < latest(a) ? -1 : 0))[0] ?? dur.netIncome;
  const ends = [...anchor[pick].keys()].sort().reverse().slice(0, period === 'annual' ? 8 : 12);
  const near = (m, end) => { if (m.has(end)) return m.get(end); for (const [e, v] of m) if (Math.abs(days(e, end)) <= 7) return v; return undefined; };
  const dv = (k, end) => near(dur[k][pick], end)?.v;
  const income = [], balance = [], cashflow = [];
  for (const end of ends) {
    const label = period === 'annual' ? end.slice(0, 4) : end.slice(0, 7);
    const rev = dv('revenue', end), cogs = dv('costOfRevenue', end), op = dv('operatingIncome', end), da = dv('da', end);
    income.push({ date: end, label, items: {
      revenue: rev, costOfRevenue: cogs, grossProfit: dv('grossProfit', end) ?? (rev != null && cogs != null ? rev - cogs : undefined), rnd: dv('rnd', end), sga: dv('sga', end),
      operatingIncome: op, interestExpense: dv('interestExpense', end), pretaxIncome: dv('pretaxIncome', end), incomeTax: dv('incomeTax', end), netIncome: dv('netIncome', end),
      ebitda: op != null && da != null ? op + da : undefined, da, eps: dv('eps', end), epsDiluted: dv('epsDiluted', end), sharesDiluted: dv('sharesDiluted', end),
    } });
    const iv = (k) => near(inst[k], end);
    const st = iv('shortTermDebt'), lt = iv('longTermDebt'), ta = iv('totalAssets'), tl = iv('totalLiabilities');
    const eq = iv('equity') ?? (ta != null && tl != null ? ta - tl : undefined);
    balance.push({ date: end, label, items: {
      cash: iv('cash'), shortTermInvestments: iv('shortTermInvestments'), receivables: iv('receivables'), inventory: iv('inventory'), currentAssets: iv('currentAssets'),
      ppe: iv('ppe'), goodwill: iv('goodwill'), totalAssets: ta, currentLiabilities: iv('currentLiabilities'), shortTermDebt: st, longTermDebt: lt,
      totalDebt: st != null || lt != null ? (st ?? 0) + (lt ?? 0) : undefined, totalLiabilities: tl ?? (ta != null && eq != null ? ta - eq : undefined),
      equity: eq, retainedEarnings: iv('retainedEarnings'),
    } });
    const ocf = dv('operatingCashFlow', end), capex = dv('capexPaid', end);
    const neg = (x) => (x == null ? undefined : -Math.abs(x));
    cashflow.push({ date: end, label, items: {
      operatingCashFlow: ocf, capex: neg(capex), freeCashFlow: ocf != null ? ocf - Math.abs(capex ?? 0) : undefined, dividendsPaid: neg(dv('dividendsPaidPos', end)),
      buybacks: neg(dv('buybacksPos', end)), sbc: dv('sbc', end), da, netIncome: dv('netIncome', end),
    } });
  }
  const strip = (rows) => rows.map((r) => ({ ...r, items: Object.fromEntries(Object.entries(r.items).filter(([, v]) => v != null && Number.isFinite(v))) }));
  return { symbol: sym, currency: 'USD', income: strip(income), balance: strip(balance), cashflow: strip(cashflow), dps: dur.dps };
}

function metricsFrom(sym, fin, finQ, price, q) {
  const inc = fin.income, bal = fin.balance, cf = fin.cashflow;
  // Trailing 12 months = the last four quarters, but only when they are back-to-back and at least
  // as recent as the last annual report; otherwise the last full year is the honest number.
  const quartersOk = (r) => r.length === 4 && days(r[3].date, r[0].date) > 240 && days(r[3].date, r[0].date) < 300 && (!inc[0] || r[0].date >= inc[0].date);
  const ttm = (k) => { const r = finQ.income.slice(0, 4); return quartersOk(r) && r.every((p) => p.items[k] != null) ? r.reduce((s, p) => s + p.items[k], 0) : inc[0]?.items[k]; };
  const ttmCf = (k) => { const r = finQ.cashflow.slice(0, 4); return quartersOk(r) && r.every((p) => p.items[k] != null) ? r.reduce((s, p) => s + p.items[k], 0) : cf[0]?.items[k]; };
  const rev = ttm('revenue'), ni = ttm('netIncome'), op = ttm('operatingIncome'), gp = ttm('grossProfit');
  const qFresh = finQ.balance[0] && (!bal[0] || finQ.balance[0].date >= bal[0].date);
  const b = (qFresh ? finQ.balance[0].items : bal[0]?.items) ?? {};
  const eps = ttm('epsDiluted') ?? ttm('eps');
  const shares = q?.sharesOutstanding ?? inc[0]?.items.sharesDiluted;
  const mcap = q?.marketCap ?? (price && shares ? price * shares : undefined);
  const div = (a, c) => (a != null && c ? a / c : undefined);
  const g = (k) => { const a = inc[0]?.items[k], p = inc[1]?.items[k]; return a != null && p ? a / Math.abs(p) - 1 : undefined; };
  const g5 = (() => { const a = inc[0]?.items.revenue, p = inc[5]?.items.revenue; return a && p && p > 0 && a > 0 ? (a / p) ** (1 / 5) - 1 : undefined; })();
  const debt = b.totalDebt, cash = (b.cash ?? 0) + (b.shortTermInvestments ?? 0);
  const ev = mcap != null ? mcap + (debt ?? 0) - cash : undefined;
  // Without depreciation the "EBITDA" would just be operating profit and the ratio far too high: leave it out.
  const daT = ttm('da') ?? ttmCf('da');
  const ebitda = op != null && daT != null ? op + daT : undefined;
  const dpsAnnual = q?.dividendPerShare;
  const pe = q?.pe ?? (price && eps && eps > 0 ? price / eps : undefined);
  const dividends = ttmCf('dividendsPaid');
  return Object.fromEntries(Object.entries({
    symbol: sym, price, marketCap: mcap, enterpriseValue: ev, pe, forwardPe: q?.forwardPe, pb: div(mcap, b.equity), ps: div(mcap, rev),
    evEbitda: ebitda && ebitda > 0 ? div(ev, ebitda) : undefined, evRevenue: div(ev, rev), eps,
    dividendYield: q?.dividendYield ?? (dividends && mcap ? Math.abs(dividends) / mcap : undefined), dividendPerShare: dpsAnnual,
    payoutRatio: dividends != null && ni && ni > 0 ? Math.abs(dividends) / ni : undefined,
    roe: div(ni, b.equity), roa: div(ni, b.totalAssets), grossMargin: div(gp, rev), operatingMargin: div(op, rev), netMargin: div(ni, rev),
    revenueGrowth: g('revenue'), epsGrowth: g('epsDiluted') ?? g('eps'), revenueGrowth5y: g5, debtToEquity: div(debt, b.equity),
    currentRatio: div(b.currentAssets, b.currentLiabilities), beta: q?.beta, high52: q?.high52, low52: q?.low52,
    bookValuePerShare: div(b.equity, shares), revenuePerShare: div(rev, shares), ebitda, revenue: rev,
  }).filter(([, v]) => v !== undefined && v !== null && (typeof v !== 'number' || Number.isFinite(v))));
}

/* --------------------------- Other datasets --------------------------- */

const TENORS = [['1 Mo', '1M', 1 / 12], ['2 Mo', '2M', 2 / 12], ['3 Mo', '3M', 0.25], ['4 Mo', '4M', 4 / 12], ['6 Mo', '6M', 0.5], ['1 Yr', '1Y', 1], ['2 Yr', '2Y', 2], ['3 Yr', '3Y', 3], ['5 Yr', '5Y', 5], ['7 Yr', '7Y', 7], ['10 Yr', '10Y', 10], ['20 Yr', '20Y', 20], ['30 Yr', '30Y', 30]];
function parseTreasury(csv) {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines[0].split(',').map((h) => h.replace(/"/g, '').trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(',').map((c) => c.replace(/"/g, '').trim());
    const [m, d, y] = cells[0].split('/');
    const points = [];
    for (const [col, tenor, t] of TENORS) { const i = header.indexOf(col); const v = i >= 0 ? Number(cells[i]) : NaN; if (i >= 0 && cells[i] !== '' && Number.isFinite(v)) points.push({ tenor, t, y: v }); }
    return { date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, points };
  }).filter((c) => c.points.length > 3);
}

const MACRO = {
  CPI: ['BLS/cu/CUSR0000SA0', 'BLS/cu/CUUR0000SA0'], // older history; recent months come straight from BLS below
  UNRATE: ['BLS/ln/LNS14000000'],
  FEDFUNDS: ['FED/H15/RIFSPFF_N.M'],
  GDP: ['BEA/NIPA-T10106/A191RX-Q', 'BEA/NIPA-T10106/A191RX1-Q'],
  M2: [],
  PAYROLLS: ['BLS/ce/CES0000000001'],
  RETAIL: [],
  WTI: ['EIA/PET/RWTC.M', 'EIA/PET/PET.RWTC.M'],
};
/** Find a series inside a DBnomics dataset by words in its name (codes there are not guessable). */
async function dbnomicsFind(dataset, q, re) {
  const j = await get(`https://api.db.nomics.world/v22/series/${dataset}?q=${encodeURIComponent(q)}&limit=50&observations=0&format=json`);
  const docs = j?.series?.docs ?? [];
  log(`dbnomics ${dataset} "${q}":`, docs.slice(0, 8).map((d) => `${d.series_code} = ${d.series_name}`).join(' | '));
  const hit = docs.find((d) => re.test(`${d.series_code} ${d.series_name}`));
  if (!hit) throw new Error('no matching series');
  return dbnomics(`${dataset}/${hit.series_code}`);
}

/** Find a dataset of a DBnomics provider by name, then a series in it by name. */
async function dbnomicsSearch(provider, datasetRe, q, seriesRe) {
  const j = await get(`https://api.db.nomics.world/v22/providers/${provider}`);
  const flat = []; const walk = (n) => { for (const c of n ?? []) { if (c.code) flat.push(c); walk(c.children); } }; walk(j?.category_tree);
  const ds = flat.filter((d) => datasetRe.test(`${d.code} ${d.name}`));
  log(`dbnomics ${provider} datasets matching ${datasetRe}:`, ds.slice(0, 6).map((d) => `${d.code}=${d.name}`).join(' | '));
  for (const d of ds.slice(0, 4)) { try { return await dbnomicsFind(`${provider}/${d.code}`, q, seriesRe); } catch (e) { log(`  ${d.code}: ${e.message}`); } }
  throw new Error('not found');
}

/** Monthly WTI crude price from the EIA's own history table (HTML). */
async function eiaWti() {
  const html = await get('https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=RWTC&f=M', { text: true });
  const out = [];
  for (const row of html.split(/<tr[^>]*>/i)) {
    const y = row.match(/>\s*(?:&nbsp;)*\s*((?:19|20)\d{2})\s*</); if (!y) continue;
    const cells = [...row.matchAll(/<td[^>]*class="B3"[^>]*>([^<]*)<\/td>/gi)].map((m) => m[1].replace(/&nbsp;|,/g, '').trim());
    cells.slice(0, 12).forEach((c, i) => { if (c && Number.isFinite(+c)) out.push({ date: `${y[1]}-${String(i + 1).padStart(2, '0')}-01`, value: +c }); });
  }
  if (out.length < 24) throw new Error('could not read the EIA table');
  return out.filter((p) => p.date >= '1995-01-01').sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Recent months straight from the Bureau of Labor Statistics (the DBnomics mirror can lag). */
async function blsRecent(ids) {
  const y = new Date().getUTCFullYear();
  const res = await fetch('https://api.bls.gov/publicAPI/v1/timeseries/data/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA_BROWSER },
    body: JSON.stringify({ seriesid: ids, startyear: String(y - 9), endyear: String(y) }), signal: AbortSignal.timeout(30000),
  });
  const j = await res.json();
  if (j.status !== 'REQUEST_SUCCEEDED') throw new Error(`BLS: ${j.status} ${[].concat(j.message ?? []).join(' ')}`);
  const out = {};
  for (const s of j.Results?.series ?? []) {
    out[s.seriesID] = s.data.filter((d) => /^M(0[1-9]|1[0-2])$/.test(d.period) && Number.isFinite(+d.value))
      .map((d) => ({ date: `${d.year}-${d.period.slice(1)}-01`, value: +d.value })).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  return out;
}

/** Monthly retail & food services sales from the Census Bureau (no key needed for light use). */
async function censusRetail() {
  const y = new Date().getUTCFullYear();
  const j = await get(`https://api.census.gov/data/timeseries/eits/marts?get=cell_value,time_slot_id,error_data&category_code=44X72&data_type_code=SM&seasonally_adj=yes&time=from+${y - 25}`);
  const head = j[0]; const iv = head.indexOf('cell_value'), it = head.indexOf('time');
  return j.slice(1).filter((r) => r[head.indexOf('error_data')] !== 'yes').map((r) => ({ date: `${r[it]}-01`, value: +String(r[iv]).replace(/,/g, '') }))
    .filter((p) => Number.isFinite(p.value)).sort((a, b) => (a.date < b.date ? -1 : 1));
}

async function dbnomics(code) {
  const j = await get(`https://api.db.nomics.world/v22/series/${code}?observations=1&format=json`);
  const d = j?.series?.docs?.[0];
  if (!d?.period?.length) throw new Error('no data');
  const pts = [];
  for (let i = 0; i < d.period.length; i++) {
    const v = d.value[i]; if (v == null || v === 'NA' || !Number.isFinite(+v)) continue;
    const p = String(d.period_start_day?.[i] ?? d.period[i]);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : /^\d{4}-\d{2}$/.test(p) ? `${p}-01` : /^\d{4}-Q\d$/.test(p) ? `${p.slice(0, 4)}-${String((+p.slice(6) - 1) * 3 + 1).padStart(2, '0')}-01` : p;
    if (date >= '1995-01-01') pts.push({ date, value: +v });
  }
  return pts;
}

function parseRss(xml, max = 12) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (t) => (m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    let title = tag('title'); const source = tag('source') || 'Google News';
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const dt = Date.parse(tag('pubDate'));
    if (!title) continue;
    items.push({ id: `g${items.length}-${Number.isFinite(dt) ? dt : 0}`, headline: title, source, url: tag('link'), datetime: Number.isFinite(dt) ? dt : Date.now() });
    if (items.length >= max) break;
  }
  return items;
}

/* --------------------------- Main --------------------------- */

async function main() {
  const t0 = Date.now();
  await mkdir(OUT, { recursive: true });
  const U = await universe();
  let eq = U.eq, etf = U.etf, crypto = U.crypto;
  if (QUICK) { eq = eq.slice(0, 4); etf = etf.slice(0, 2); crypto = crypto.slice(0, 2); }
  log(`universe: ${eq.length} stocks, ${etf.length} ETFs, ${crypto.length} coins → ${OUT}`);
  const index = { v: 1, builtAt: Date.now(), asOf: null, prices: {}, fundamentals: [], news: [], crypto: [], datasets: {}, sources: {} };
  const lastDay = [];

  // 1) Equity + ETF prices
  const all = [...eq.map((e) => ({ ...e, etf: false })), ...etf.map((e) => ({ ...e, etf: true }))];
  const priceMeta = {};
  await pool(all, 3, 350, async (u) => {
    let bars, src;
    try { bars = await stockanalysis(u.symbol, u.etf); src = 'stockanalysis.com'; tally('prices:stockanalysis', true); }
    catch (e) {
      tally('prices:stockanalysis', false);
      try { bars = await cnbcBars(u.symbol); src = 'CNBC'; tally('prices:cnbc', true); } catch { tally('prices:cnbc', false); log(`no prices for ${u.symbol}: ${e.message}`); return; }
    }
    await save(`px/${fname(u.symbol)}.json`, packBars(u.symbol, src, bars));
    index.prices[u.symbol] = { src, n: bars.length, last: day(bars[bars.length - 1].t) };
    priceMeta[u.symbol] = bars;
    lastDay.push(day(bars[bars.length - 1].t));
  });

  // 2) Crypto (Binance public mirror, ~1000 days)
  await pool(crypto, 3, 200, async (u) => {
    try {
      const k = await get(`https://data-api.binance.vision/api/v3/klines?symbol=${u.symbol}USDT&interval=1d&limit=1000`);
      const bars = k.map((r) => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[7] }));
      if (bars.length < 5) throw new Error('few rows');
      await save(`px/${fname(u.symbol)}.json`, packBars(u.symbol, 'Binance', bars));
      index.prices[u.symbol] = { src: 'Binance', n: bars.length, last: day(bars[bars.length - 1].t), crypto: true };
      index.crypto.push(u.symbol);
      tally('crypto', true);
    } catch (e) { tally('crypto', false); log(`no crypto ${u.symbol}: ${e.message}`); }
  });

  // 3) Valuation figures + SEC statements → fundamentals per stock
  const q = await cnbcQuotes([...eq.map((e) => e.symbol), ...etf.map((e) => e.symbol)]);
  await pool(eq, 2, 250, async (u) => {
    try {
      const cik = await cikFor(u.symbol, u.name);
      if (!cik) throw new Error('no CIK');
      const [facts, sub] = await Promise.all([
        get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { ua: UA_SEC, timeout: 45000 }),
        get(`https://data.sec.gov/submissions/CIK${cik}.json`, { ua: UA_SEC }).catch(() => undefined),
      ]);
      let gaap = facts?.facts?.['us-gaap'];
      if (!gaap) throw new Error('no us-gaap facts');
      // A company that re-formed as a new holding company files under a new number with little history:
      // merge in the old filer's facts (the newer filing wins wherever both cover the same period).
      if (PREDECESSOR[u.symbol]) {
        const old = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${PREDECESSOR[u.symbol]}.json`, { ua: UA_SEC, timeout: 45000 }).catch(() => undefined);
        if (old?.facts?.['us-gaap']) gaap = mergeFacts(old.facts['us-gaap'], gaap);
      }
      const annual = buildFinancials(u.symbol, gaap, 'annual');
      const quarter = buildFinancials(u.symbol, gaap, 'quarter');
      const bars = priceMeta[u.symbol];
      const price = bars?.[bars.length - 1]?.c ?? q[u.symbol]?.price;
      const cq = q[u.symbol];
      const m = metricsFrom(u.symbol, annual, quarter, price, cq);
      if (bars?.length > 250) {
        const yr = bars.slice(-252);
        m.high52 ??= Math.max(...yr.map((b) => b.h)); m.low52 ??= Math.min(...yr.map((b) => b.l));
        m.return52w = yr[yr.length - 1].c / yr[0].c - 1;
      }
      m.name = u.name; m.sector = u.sector;
      const fyEnd = sub?.fiscalYearEnd ? `${sub.fiscalYearEnd.slice(0, 2)}/${sub.fiscalYearEnd.slice(2)}` : undefined;
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const addr = sub?.addresses?.business;
      const profile = {
        symbol: u.symbol, name: u.name, sector: u.sector, industry: sub?.sicDescription ? String(sub.sicDescription).replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\B\w+/g, (w) => w.toLowerCase()) : undefined,
        exchange: cq?.exchange ?? sub?.exchanges?.[0], country: addr?.stateOrCountry && addr.stateOrCountry.length === 2 ? 'US' : addr?.stateOrCountryDescription, currency: 'USD',
        marketCap: m.marketCap, sharesOutstanding: cq?.sharesOutstanding,
        description: `${u.name} files with the SEC as “${sub?.sicDescription ?? u.sector}”${addr?.city ? `, headquartered in ${addr.city.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase())}${addr.stateOrCountry ? `, ${addr.stateOrCountry}` : ''}` : ''}.${fyEnd ? ` Its fiscal year ends in ${months[+fyEnd.slice(0, 2) - 1]}.` : ''} (Short factual summary from SEC filing data — a full business description needs a data key.)`,
      };
      const strip = ({ dps, ...f }) => f;
      await save(`fund/${fname(u.symbol)}.json`, { profile, metrics: m, annual: strip(annual), quarter: strip(quarter), src: 'SEC EDGAR + CNBC' });
      index.fundamentals.push(u.symbol);
      tally('sec', true);
    } catch (e) { tally('sec', false); log(`no fundamentals for ${u.symbol}: ${e.message}`); }
  });
  // ETFs: just the quote figures
  for (const u of etf) if (q[u.symbol]) { await save(`fund/${fname(u.symbol)}.json`, { profile: { symbol: u.symbol, name: u.name, exchange: q[u.symbol].exchange, currency: 'USD' }, metrics: { symbol: u.symbol, name: u.name, ...Object.fromEntries(Object.entries(q[u.symbol]).filter(([k, v]) => v !== undefined && !['name', 'exchange', 'currency'].includes(k))) }, src: 'CNBC' }); index.fundamentals.push(u.symbol); }

  // 4) Treasury yield curves (this year + last year)
  try {
    const y = new Date().getUTCFullYear();
    const csvs = await Promise.allSettled([y, y - 1].map((yy) => get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yy}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yy}&page&_format=csv`, { text: true })));
    const curves = csvs.flatMap((r) => (r.status === 'fulfilled' ? parseTreasury(r.value) : [])).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!curves.length) throw new Error('no rows');
    // compact: one row per day, one column per maturity
    const cols = TENORS.map(([, tenor, t]) => [tenor, +t.toFixed(4)]);
    await save('yields.json', { cols, rows: curves.map((c) => [c.date, ...cols.map(([tenor]) => c.points.find((p) => p.tenor === tenor)?.y ?? null)]) });
    index.datasets.yields = { n: curves.length, last: curves[0].date }; tally('treasury', true);
  } catch (e) { tally('treasury', false); log('treasury failed:', e.message); }

  // 5) Currencies (ECB via Frankfurter), 5 years, USD base
  try {
    const start = new Date(Date.now() - 5 * 365 * 86_400_000).toISOString().slice(0, 10);
    const j = await get(`https://api.frankfurter.dev/v1/${start}..?base=USD&symbols=EUR,GBP,JPY,CHF,AUD,CAD,NZD,CNY,MXN,INR,SEK,NOK,HKD,SGD,KRW,BRL,ZAR,TRY,PLN`);
    const dates = Object.keys(j.rates).sort();
    await save('fx.json', { base: 'USD', dates, rates: Object.fromEntries(Object.keys(j.rates[dates[dates.length - 1]]).map((c) => [c, dates.map((d) => j.rates[d][c] ?? null)])) });
    index.datasets.fx = { n: dates.length, last: dates[dates.length - 1] }; tally('fx', true);
  } catch (e) { tally('fx', false); log('fx failed:', e.message); }

  // 6) Economic series
  const macro = {};
  for (const [id, codes] of Object.entries(MACRO)) {
    for (const code of codes) {
      try { macro[id] = await dbnomics(code); log(`macro ${id} ← ${code} (${macro[id].length})`); tally('macro', true); break; }
      catch (e) { log(`macro ${id}: ${code} failed (${e.message})`); }
    }
    if (!macro[id]) tally('macro', false);
    await sleep(300);
  }
  // Splice in the latest months from BLS itself.
  try {
    const ids = { CPI: 'CUSR0000SA0', UNRATE: 'LNS14000000', PAYROLLS: 'CES0000000001' };
    const b = await blsRecent(Object.values(ids));
    for (const [id, sid] of Object.entries(ids)) {
      const recent = b[sid] ?? [];
      if (!recent.length) continue;
      const older = (macro[id] ?? []).filter((p) => p.date < recent[0].date);
      macro[id] = [...older, ...recent];
      log(`macro ${id} ← BLS (${recent.length} recent, last ${recent[recent.length - 1].date})`);
    }
  } catch (e) { log('BLS direct failed:', e.message); }
  if (!macro.M2) { try { macro.M2 = await dbnomicsSearch('FED', /money stock|H\.?6\b/i, 'M2', /M2(?!.*not seasonally)/i); log(`macro M2 (${macro.M2.length})`); } catch (e) { log('M2 failed:', e.message); } }
  if (!macro.RETAIL) {
    try { macro.RETAIL = await censusRetail(); log(`macro RETAIL ← Census (${macro.RETAIL.length})`); }
    catch (e) {
      log('Census retail failed:', e.message);
      try { macro.RETAIL = await dbnomicsSearch('CENSUS', /retail/i, 'retail and food services', /retail and food services.*total|44X72/i); } catch (e2) { log('RETAIL via DBnomics failed:', e2.message); }
    }
  }
  try { const w = await eiaWti(); if (!macro.WTI || w[w.length - 1].date > macro.WTI[macro.WTI.length - 1].date) { macro.WTI = w; log(`macro WTI ← EIA (${w.length})`); } } catch (e) { log('EIA WTI failed:', e.message); }
  for (const [id, v] of Object.entries(macro)) log(`macro ${id}: last ${v[v.length - 1]?.date}`);
  if (!macro.FEDFUNDS) {
    try {
      const j = await get('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1500.json');
      const byMonth = new Map();
      for (const r of j.refRates ?? []) byMonth.set(r.effectiveDate.slice(0, 7), r.percentRate);
      macro.FEDFUNDS = [...byMonth.entries()].sort().map(([m, v]) => ({ date: `${m}-01`, value: v }));
    } catch (e) { log('nyfed failed:', e.message); }
  }
  if (Object.keys(macro).length) { await save('macro.json', macro); index.datasets.macro = Object.fromEntries(Object.entries(macro).map(([k, v]) => [k, v[v.length - 1]?.date])); }

  // 7) Headlines (Google News RSS)
  const news = {};
  try { news._market = parseRss(await get('https://news.google.com/rss/search?q=stock+market&hl=en-US&gl=US&ceid=US:en', { text: true }), 20); tally('news', true); } catch (e) { tally('news', false); }
  try { news._crypto = parseRss(await get('https://news.google.com/rss/search?q=crypto+bitcoin&hl=en-US&gl=US&ceid=US:en', { text: true }), 15); } catch { /* optional */ }
  await pool([...eq, ...etf.slice(0, 6)], 2, 500, async (u) => {
    try {
      const name = u.name.replace(/\s*\(.*\)|,? (Inc|Corp|Co|plc|Ltd|Holdings|Group|Companies|Company)\.?$/gi, '').trim();
      const items = parseRss(await get(`https://news.google.com/rss/search?q=${encodeURIComponent(`"${name}" OR ${u.symbol} stock`)}&hl=en-US&gl=US&ceid=US:en`, { text: true }), 10);
      if (items.length) { news[u.symbol] = items.map((x) => ({ ...x, tickers: [u.symbol] })); tally('news', true); }
    } catch { tally('news', false); }
  });
  if (Object.keys(news).length) { await save('news.json', news); index.news = Object.keys(news); }

  index.asOf = lastDay.length ? new Date(Math.max(...lastDay) * 86_400_000).toISOString().slice(0, 10) : null;
  index.files = files.slice();
  index.sources = { prices: 'stockanalysis.com / CNBC (end of day)', crypto: 'Binance', statements: 'SEC EDGAR XBRL', valuation: 'CNBC', yields: 'US Treasury', fx: 'ECB via Frankfurter', macro: 'DBnomics (BLS, Federal Reserve, BEA) / NY Fed', news: 'Google News' };
  index.stats = stats;
  await save('index.json', index);
  log(`done in ${((Date.now() - t0) / 1000).toFixed(0)}s · as of ${index.asOf} · ${files.length} files`);
  log('stats', JSON.stringify(stats));
}

export { durationSeries, buildFinancials, metricsFrom, cikFor, mergeFacts };

// Run only when executed directly (the pure helpers above can be imported for checks).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { log('FAILED (build continues without a snapshot):', e?.stack ?? e); process.exit(0); });
}
