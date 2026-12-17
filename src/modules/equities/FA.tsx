/**
 * FA — Financial analysis: income statement, balance sheet, cash flow and
 * ratios for up to 10 years, with charts and a generated plain-English read.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { getFinancials, getRatioHistory } from '../../lib/data/market';
import { Async, SourceBadge } from '../../components/data';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Tabs } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtCompact, fmtPct, fmtNum, isNum, signClass } from '../../lib/format';
import { useSec, EquityOnly, cagr, safeDiv } from '../shared';
import type { Financials, StatementPeriod } from '../../lib/data/types';

type Tab = 'income' | 'balance' | 'cashflow' | 'ratios' | 'charts';
type Fmt = 'money' | 'pct' | 'num' | 'x';
interface Row { key: string; label: string; info?: string; fmt?: Fmt; bold?: boolean; indent?: boolean }

const INCOME: Row[] = [
  { key: 'revenue', label: 'Revenue', info: 'revenue', bold: true },
  { key: 'costOfRevenue', label: 'Cost of revenue', info: 'cogs', indent: true },
  { key: 'grossProfit', label: 'Gross profit', info: 'gross-margin', bold: true },
  { key: 'rnd', label: 'Research & development', indent: true },
  { key: 'sga', label: 'Selling, general & admin', indent: true },
  { key: 'operatingIncome', label: 'Operating income (EBIT)', info: 'operating-income', bold: true },
  { key: 'interestExpense', label: 'Interest expense', indent: true },
  { key: 'pretaxIncome', label: 'Pre-tax income' },
  { key: 'incomeTax', label: 'Income tax', indent: true },
  { key: 'netIncome', label: 'Net income', info: 'net-income', bold: true },
  { key: 'ebitda', label: 'EBITDA', info: 'ebitda' },
  { key: 'epsDiluted', label: 'EPS (diluted)', info: 'eps', fmt: 'num' },
  { key: 'sharesDiluted', label: 'Diluted shares', info: 'shares-outstanding' },
];
const BALANCE: Row[] = [
  { key: 'cash', label: 'Cash & equivalents' },
  { key: 'shortTermInvestments', label: 'Short-term investments', indent: true },
  { key: 'receivables', label: 'Receivables', indent: true },
  { key: 'inventory', label: 'Inventory', indent: true },
  { key: 'currentAssets', label: 'Total current assets', bold: true },
  { key: 'ppe', label: 'Property, plant & equipment' },
  { key: 'goodwill', label: 'Goodwill', info: 'goodwill' },
  { key: 'totalAssets', label: 'Total assets', bold: true },
  { key: 'currentLiabilities', label: 'Total current liabilities' },
  { key: 'totalDebt', label: 'Total debt', info: 'net-debt' },
  { key: 'totalLiabilities', label: 'Total liabilities', bold: true },
  { key: 'equity', label: "Shareholders' equity", info: 'equity-sh', bold: true },
  { key: 'retainedEarnings', label: 'Retained earnings', info: 'retained-earnings', indent: true },
];
const CASHFLOW: Row[] = [
  { key: 'netIncome', label: 'Net income', info: 'net-income' },
  { key: 'da', label: 'Depreciation & amortisation', info: 'da', indent: true },
  { key: 'sbc', label: 'Stock-based compensation', info: 'sbc', indent: true },
  { key: 'operatingCashFlow', label: 'Operating cash flow', info: 'operating-cash-flow', bold: true },
  { key: 'capex', label: 'Capital expenditure', info: 'capex' },
  { key: 'freeCashFlow', label: 'Free cash flow', info: 'fcf', bold: true },
  { key: 'dividendsPaid', label: 'Dividends paid', info: 'dividend' },
  { key: 'buybacks', label: 'Share buybacks', info: 'buybacks' },
];
const RATIOS: Row[] = [
  { key: 'revGrowth', label: 'Revenue growth (YoY)', info: 'yoy', fmt: 'pct' },
  { key: 'grossMargin', label: 'Gross margin', info: 'gross-margin', fmt: 'pct' },
  { key: 'opMargin', label: 'Operating margin', info: 'operating-margin', fmt: 'pct' },
  { key: 'netMargin', label: 'Net margin', info: 'net-margin', fmt: 'pct' },
  { key: 'fcfMargin', label: 'FCF margin', info: 'fcf', fmt: 'pct' },
  { key: 'roe', label: 'Return on equity', info: 'roe', fmt: 'pct' },
  { key: 'roa', label: 'Return on assets', info: 'roa', fmt: 'pct' },
  { key: 'de', label: 'Debt / equity', info: 'debt-to-equity', fmt: 'x' },
  { key: 'currentRatio', label: 'Current ratio', info: 'current-ratio', fmt: 'x' },
  { key: 'epsGrowth', label: 'EPS growth (YoY)', info: 'eps', fmt: 'pct' },
];

/** Derive ratio rows from the three statements (all plain divisions; see comments). */
function computeRatios(f: Financials): StatementPeriod[] {
  const bal = new Map(f.balance.map((p) => [p.date, p.items]));
  const cf = new Map(f.cashflow.map((p) => [p.date, p.items]));
  return f.income.map((p, i) => {
    const it = p.items, b = bal.get(p.date) ?? {}, c = cf.get(p.date) ?? {};
    const prev = f.income[i + 1]?.items; // statements are newest-first
    const debt = b.totalDebt ?? ((b.shortTermDebt ?? 0) + (b.longTermDebt ?? 0) || undefined);
    const fcf = c.freeCashFlow ?? (isNum(c.operatingCashFlow) && isNum(c.capex) ? c.operatingCashFlow - Math.abs(c.capex) : undefined);
    return {
      date: p.date, label: p.label, items: {
        revGrowth: prev ? safeDiv((it.revenue ?? NaN) - (prev.revenue ?? NaN), prev.revenue) : undefined, // (this year − last year) / last year
        grossMargin: safeDiv(it.grossProfit, it.revenue), // gross profit / revenue
        opMargin: safeDiv(it.operatingIncome, it.revenue), // operating income / revenue
        netMargin: safeDiv(it.netIncome, it.revenue), // net income / revenue
        fcfMargin: safeDiv(fcf, it.revenue), // free cash flow / revenue
        roe: safeDiv(it.netIncome, b.equity), // net income / shareholders' equity
        roa: safeDiv(it.netIncome, b.totalAssets), // net income / total assets
        de: safeDiv(debt, b.equity), // total debt / equity
        currentRatio: safeDiv(b.currentAssets, b.currentLiabilities), // current assets / current liabilities
        epsGrowth: prev && prev.epsDiluted && prev.epsDiluted > 0 ? safeDiv((it.epsDiluted ?? NaN) - prev.epsDiluted, prev.epsDiluted) : undefined,
      },
    };
  });
}

function fmtVal(v: number | undefined, f: Fmt = 'money') {
  if (!isNum(v)) return '—';
  if (f === 'pct') return fmtPct(v, 1);
  if (f === 'num') return fmtNum(v, 2);
  if (f === 'x') return `${v.toFixed(2)}×`;
  return fmtCompact(v, 2);
}

function StatementTable({ periods, lines, name, ratio }: { periods: StatementPeriod[]; lines: Row[]; name: string; ratio?: boolean }) {
  const cols = [...periods].reverse(); // oldest → newest, left to right
  const n = cols.length;
  const years = n > 1 ? (new Date(cols[n - 1].date).getTime() - new Date(cols[0].date).getTime()) / (365.25 * 864e5) : 0;
  const rows = lines.filter((l) => cols.some((p) => isNum(p.items[l.key])));
  const columns: Column<Row>[] = [
    { key: 'item', label: 'Item', sticky: true, align: 'left', value: (l) => l.label, render: (l) => <span className={`inline-flex items-center gap-1 ${l.bold ? 'text-zinc-100 font-semibold' : 'text-zinc-300'} ${l.indent ? 'pl-3' : ''}`}>{l.label}{l.info && <Info id={l.info} />}</span>, width: 190 },
    ...cols.map((p) => ({ key: p.date, label: p.label, value: (l: Row) => p.items[l.key], render: (l: Row) => <span className={`num ${(p.items[l.key] ?? 0) < 0 ? 'text-down' : ''}`}>{fmtVal(p.items[l.key], l.fmt)}</span> })),
    ...(!ratio && years >= 1 ? [{ key: 'cagr', label: `CAGR`, info: 'cagr', value: (l: Row) => (l.fmt ? undefined : cagr(cols[0].items[l.key], cols[n - 1].items[l.key], years)), render: (l: Row) => { const g = l.fmt ? undefined : cagr(cols[0].items[l.key], cols[n - 1].items[l.key], years); return <span className={`num ${signClass(g)}`}>{isNum(g) ? fmtPct(g, 1) : '—'}</span>; } }] : []),
  ];
  return <DataTable rows={rows} columns={columns} rowKey={(l) => l.key} csvName={name} />;
}

export default function FA() {
  const sec = useSec();
  const [tab, setTab] = useParam<Tab>('tab', 'income');
  const [period, setPeriod] = useParam<'annual' | 'quarter'>('period', 'annual');
  const fin = useData(sec.kind === 'equity' ? `fin:${sec.symbol}:${period}` : null, () => getFinancials(sec.symbol, period), { maxAgeMs: 6 * 3_600_000 });
  const hist = useData(sec.kind === 'equity' && tab === 'ratios' ? `ratiohist:${sec.symbol}` : null, () => getRatioHistory(sec.symbol), { maxAgeMs: 6 * 3_600_000 });
  if (sec.kind !== 'equity') return <EquityOnly sec={sec} fn="FA" />;

  return (
    <div className="p-2 space-y-2">
      <div className="flex flex-wrap gap-2 items-center">
        <Tabs value={tab} onChange={setTab} options={[{ value: 'income', label: 'Income' }, { value: 'balance', label: 'Balance sheet' }, { value: 'cashflow', label: 'Cash flow' }, { value: 'ratios', label: 'Ratios' }, { value: 'charts', label: 'Charts' }]} />
        <Tabs value={period} onChange={setPeriod} options={[{ value: 'annual', label: 'Annual' }, { value: 'quarter', label: 'Quarterly' }]} />
        <span className="ml-auto">{fin.data && <SourceBadge meta={fin.data.meta} />}</span>
      </div>
      <Async state={fin} what={`financial statements for ${sec.symbol}`}>
        {(f) => <FAContent f={f.data} tab={tab} period={period} hist={hist.data?.data} />}
      </Async>
    </div>
  );
}

function FAContent({ f, tab, period, hist }: { f: Financials; tab: Tab; period: 'annual' | 'quarter'; hist?: StatementPeriod[] }) {
  const ratios = useMemo(() => computeRatios(f), [f]);
  const summary = useMemo(() => buildSummary(f, ratios, period), [f, ratios, period]);
  const chartData = useMemo(() => {
    const cf = new Map(f.cashflow.map((p) => [p.date, p.items]));
    const r = new Map(ratios.map((p) => [p.date, p.items]));
    return [...f.income].reverse().map((p) => ({
      label: p.label, Revenue: p.items.revenue, 'Net income': p.items.netIncome, 'Free cash flow': cf.get(p.date)?.freeCashFlow,
      'Gross margin': (r.get(p.date)?.grossMargin ?? NaN) * 100, 'Operating margin': (r.get(p.date)?.opMargin ?? NaN) * 100, 'Net margin': (r.get(p.date)?.netMargin ?? NaN) * 100,
    }));
  }, [f, ratios]);

  return (
    <div className="space-y-2">
      <Summary lines={summary} />
      {tab === 'income' && <><LearnNote title="Income statement">Read top to bottom: sales (revenue) minus the cost of making the product gives <b>gross profit</b>; minus running costs gives <b>operating income</b>; minus interest and tax gives <b>net income</b> — the bottom line. CAGR on the right is the average yearly growth across the period shown.</LearnNote><StatementTable periods={f.income} lines={INCOME} name="income-statement" /></>}
      {tab === 'balance' && <><LearnNote title="Balance sheet">A snapshot of what the company <b>owns</b> (assets) and <b>owes</b> (liabilities) on one day. Assets − liabilities = shareholders' equity. Watch debt vs equity and whether cash covers short-term bills.</LearnNote><StatementTable periods={f.balance} lines={BALANCE} name="balance-sheet" /></>}
      {tab === 'cashflow' && <><LearnNote title="Cash flow">Profit is an accounting opinion; cash is a fact. <b>Operating cash flow</b> minus <b>capex</b> = <b>free cash flow</b>, the cash left for dividends, buybacks or paying down debt.</LearnNote><StatementTable periods={f.cashflow} lines={CASHFLOW} name="cash-flow" /></>}
      {tab === 'ratios' && (
        <>
          <LearnNote title="Ratios">Ratios turn raw numbers into comparable percentages. Look for <b>stable or rising margins</b> and <b>ROE</b>, and debt that is not growing faster than equity.</LearnNote>
          <StatementTable periods={ratios} lines={RATIOS} name="ratios" ratio />
          {hist && hist.length > 0 && (
            <div className="pt-2">
              <div className="text-[10px] uppercase tracking-wider text-muted mb-1">Reported ratio history (Finnhub, up to 10 years)</div>
              <StatementTable periods={hist} ratio name="ratio-history" lines={[
                { key: 'pe', label: 'P/E', info: 'pe', fmt: 'x' }, { key: 'pb', label: 'P/B', info: 'pb', fmt: 'x' }, { key: 'ps', label: 'P/S', info: 'ps', fmt: 'x' },
                { key: 'roeTTM', label: 'ROE', info: 'roe', fmt: 'pct' }, { key: 'roe', label: 'ROE', info: 'roe', fmt: 'pct' }, { key: 'roic', label: 'ROIC', info: 'roic', fmt: 'pct' },
                { key: 'grossMargin', label: 'Gross margin', info: 'gross-margin', fmt: 'pct' }, { key: 'operatingMargin', label: 'Operating margin', info: 'operating-margin', fmt: 'pct' },
                { key: 'netMargin', label: 'Net margin', info: 'net-margin', fmt: 'pct' }, { key: 'fcfMargin', label: 'FCF margin', info: 'fcf', fmt: 'pct' },
                { key: 'totalDebtToEquity', label: 'Debt / equity', info: 'debt-to-equity', fmt: 'x' }, { key: 'currentRatio', label: 'Current ratio', info: 'current-ratio', fmt: 'x' },
                { key: 'eps', label: 'EPS', info: 'eps', fmt: 'num' },
              ]} />
            </div>
          )}
        </>
      )}
      {tab === 'charts' && (
        <div className="grid lg:grid-cols-2 gap-2">
          <ChartBox title="Revenue, net income & free cash flow" name="fa-revenue">
            <ResponsiveContainer>
              <ComposedChart data={chartData}>
                <CartesianGrid stroke={RC.grid} vertical={false} />
                <XAxis dataKey="label" {...RC.axis} />
                <YAxis {...RC.axis} tickFormatter={(v) => fmtCompact(v, 0)} width={48} />
                <Tooltip {...RC.tooltip} formatter={(v: number) => fmtCompact(v)} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="Revenue" fill={RC.colors[0]} />
                <Bar dataKey="Net income" fill={RC.colors[1]} />
                <Line dataKey="Free cash flow" stroke={RC.colors[3]} dot={false} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartBox>
          <ChartBox title="Margins (%)" info="operating-margin" name="fa-margins">
            <ResponsiveContainer>
              <ComposedChart data={chartData}>
                <CartesianGrid stroke={RC.grid} vertical={false} />
                <XAxis dataKey="label" {...RC.axis} />
                <YAxis {...RC.axis} unit="%" width={40} />
                <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(1)}%`} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line dataKey="Gross margin" stroke={RC.colors[0]} dot={false} strokeWidth={2} />
                <Line dataKey="Operating margin" stroke={RC.colors[1]} dot={false} strokeWidth={2} />
                <Line dataKey="Net margin" stroke={RC.colors[2]} dot={false} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartBox>
        </div>
      )}
    </div>
  );
}

function buildSummary(f: Financials, ratios: StatementPeriod[], period: string): string[] {
  const out: string[] = [];
  const inc = f.income;
  if (inc.length < 2) return ['Not enough periods to describe trends.'];
  const newest = inc[0], oldest = inc[inc.length - 1];
  const years = (new Date(newest.date).getTime() - new Date(oldest.date).getTime()) / (365.25 * 864e5);
  const g = cagr(oldest.items.revenue, newest.items.revenue, years);
  if (isNum(g)) out.push(`Revenue grew from ${fmtCompact(oldest.items.revenue)} to ${fmtCompact(newest.items.revenue)} — about ${fmtPct(g, 1)} a year over ${years.toFixed(1)} years${g > 0.15 ? ' (fast growth)' : g > 0.05 ? ' (steady growth)' : g > 0 ? ' (slow growth)' : ' (shrinking)'}.`);
  const r0 = ratios[0]?.items, rN = ratios[ratios.length - 1]?.items;
  if (isNum(r0?.opMargin) && isNum(rN?.opMargin)) {
    const d = r0.opMargin - rN.opMargin;
    out.push(`Operating margin is ${fmtPct(r0.opMargin, 1)}${Math.abs(d) > 0.02 ? `, ${d > 0 ? 'up' : 'down'} from ${fmtPct(rN.opMargin, 1)} — the business is ${d > 0 ? 'becoming more' : 'becoming less'} profitable per dollar of sales` : ', roughly stable over the period'}.`);
  }
  const cf0 = f.cashflow[0]?.items;
  if (isNum(cf0?.freeCashFlow) && isNum(newest.items.netIncome) && newest.items.netIncome > 0) {
    const conv = cf0.freeCashFlow / newest.items.netIncome;
    out.push(`Free cash flow was ${fmtCompact(cf0.freeCashFlow)}, ${conv > 0.9 ? 'in line with or above' : 'below'} net income (${(conv * 100).toFixed(0)}% conversion)${conv < 0.7 ? ' — profits are not fully turning into cash, worth checking why' : ''}.`);
  }
  if (isNum(r0?.de)) out.push(`Debt is ${r0.de.toFixed(2)}× equity${r0.de > 2 ? ' — heavily borrowed' : r0.de > 1 ? ' — moderately leveraged' : ' — a conservative balance sheet'}.`);
  if (period === 'quarter') out.push('Quarterly figures can be seasonal — compare each quarter with the same quarter last year.');
  return out;
}
