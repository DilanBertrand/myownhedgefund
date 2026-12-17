/**
 * PORT — your portfolio: live P&L and allocation, plus risk analytics
 * (beta, volatility, Sharpe/Sortino, drawdown, VaR/CVaR, correlations,
 * stress tests, efficient frontier) and a plain-English risk summary.
 */
import { useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, ScatterChart, Scatter, ZAxis, BarChart, Bar, Area, AreaChart } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { getQuotes } from '../../lib/data/market';
import { useUser, uid, type Holding } from '../../store/user';
import { useSettings } from '../../store/settings';
import { useWorkspace } from '../../store/workspace';
import { guessKind } from '../../lib/data/universe';
import { simpleReturns, correlationMatrix, covarianceMatrix, mean } from '../../lib/quant/stats';
import { annualizedReturn, annualizedVol, sharpe, sortino, maxDrawdown, beta as calcBeta, historicalVaR, historicalCVaR, parametricVaR, parametricCVaR, STRESS_SCENARIOS, applyStress, type AssetClass } from '../../lib/quant/risk';
import { efficientFrontier, randomPortfolios, riskContributions, portfolioStats } from '../../lib/quant/portfolio';
import { Summary, LearnNote, Steps, Info } from '../../components/learn';
import { Section, Tabs, Stat, Btn, Select, Badge, Input } from '../../components/ui';
import { Skeleton, DataState } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { downloadCsv, stamp } from '../../lib/export';
import { fmtMoney, fmtPct, fmtPrice, fmtNum, isNum, signClass, heatColor } from '../../lib/format';
import { loadAligned } from './history';
import type { Security } from '../../lib/data/types';

type Tab = 'holdings' | 'risk' | 'frontier' | 'stress';
const CLASSES: AssetClass[] = ['equity', 'bond', 'crypto', 'commodity', 'cash', 'fx', 'other'];
const BENCH: Security = { symbol: 'SPY', kind: 'equity' };

export default function PORT() {
  const holdings = useUser((s) => s.holdings);
  const [tab, setTab] = useParam<Tab>('tab', 'holdings');
  const secs = holdings.map((h) => ({ symbol: h.symbol, kind: h.kind }) as Security);
  const qkey = `pq:${secs.map((s) => s.symbol).join(',')}`;
  const quotes = useData(holdings.length ? qkey : null, () => getQuotes(secs), { refreshMs: 60_000, maxAgeMs: 30_000 });
  const rows = holdings.map((h) => {
    const q = quotes.data?.[h.symbol];
    const live = q && 'data' in q ? q.data.price : undefined;
    const demo = q && 'meta' in q ? !!q.meta.demo : false;
    const price = h.manualPrice ?? live ?? h.cost;
    const value = price * h.quantity, basis = h.cost * h.quantity;
    return { h, price, value, basis, pnl: value - basis, pnlPct: basis ? value / basis - 1 : 0, dayPct: q && 'data' in q ? q.data.changePct : undefined, demo, stale: !live && !h.manualPrice };
  });
  const total = rows.reduce((s, r) => s + r.value, 0);
  const anyDemo = rows.some((r) => r.demo);
  return (
    <div className="p-2 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <Tabs value={tab} onChange={setTab} options={[{ value: 'holdings', label: 'Holdings & P&L' }, { value: 'risk', label: 'Risk' }, { value: 'frontier', label: 'Efficient frontier' }, { value: 'stress', label: 'Stress tests' }]} />
        {anyDemo && <Badge tone="demo" title="Some prices are DEMO data — add API keys">DEMO prices</Badge>}
        <span className="ml-auto text-[11px] text-muted">Total <span className="num text-zinc-100 text-[13px]">{fmtMoney(total)}</span></span>
      </div>
      {tab === 'holdings' && <Holdings rows={rows} total={total} loading={quotes.loading} />}
      {tab !== 'holdings' && <RiskTabs tab={tab} rows={rows} total={total} />}
    </div>
  );
}

type Row = { h: Holding; price: number; value: number; basis: number; pnl: number; pnlPct: number; dayPct?: number; demo: boolean; stale: boolean };

function Holdings({ rows, total, loading }: { rows: Row[]; total: number; loading: boolean }) {
  const { upsertHolding, removeHolding, setHoldings } = useUser.getState();
  const [sym, setSym] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const basis = rows.reduce((s, r) => s + r.basis, 0);
  const pnl = total - basis;
  const day = rows.reduce((s, r) => s + (isNum(r.dayPct) ? (r.value * r.dayPct) / (1 + r.dayPct) : 0), 0);
  const byClass = CLASSES.map((c) => ({ name: c, value: rows.filter((r) => r.h.assetClass === c).reduce((s, r) => s + r.value, 0) })).filter((x) => x.value > 0);
  const top = [...rows].sort((a, b) => b.value - a.value)[0];
  const add = () => {
    const s = sym.trim().toUpperCase(); if (!s) return;
    const kind = guessKind(s);
    upsertHolding({ id: uid(), symbol: s, kind, assetClass: kind === 'crypto' ? 'crypto' : kind === 'fx' ? 'fx' : 'equity', quantity: 1, cost: 100 });
    setSym('');
  };
  const importCsv = async (f?: File) => {
    if (!f) return;
    const p = Papa.parse<Record<string, string>>(await f.text(), { header: true, skipEmptyLines: true });
    const hs: Holding[] = p.data.filter((r) => r.symbol).map((r) => {
      const kind = (r.kind as Holding['kind']) || guessKind(r.symbol.toUpperCase());
      return { id: uid(), symbol: r.symbol.toUpperCase(), kind, assetClass: (r.assetClass as AssetClass) || (kind === 'crypto' ? 'crypto' : 'equity'), quantity: +r.quantity || 0, cost: +r.cost || 0, manualPrice: r.manualPrice ? +r.manualPrice : undefined, duration: r.duration ? +r.duration : undefined };
    });
    if (hs.length) setHoldings(hs);
  };
  const edit = (h: Holding, p: Partial<Holding>) => upsertHolding({ ...h, ...p });
  const numIn = (v: number | undefined, on: (v: number | undefined) => void, w = 'w-20', ph = '') => <input type="number" className={`${w} bg-ink border border-line rounded px-1 py-0 num text-[11px] text-right`} value={v ?? ''} placeholder={ph} onChange={(e) => { const x = parseFloat(e.target.value); on(Number.isFinite(x) ? x : undefined); }} />;

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-line rounded p-2">
        <Stat label="Market value" value={fmtMoney(total)} valueClass="text-[15px] text-white" />
        <Stat label="Cost basis" info="cost-basis" value={fmtMoney(basis)} />
        <Stat label="Unrealised P&L" info="pnl" value={`${fmtMoney(pnl)} (${fmtPct(basis ? pnl / basis : 0, 1, true)})`} valueClass={signClass(pnl)} />
        <Stat label="Today" value={fmtMoney(day)} valueClass={signClass(day)} />
      </div>
      <Summary lines={[
        `Your ${rows.length} holdings are worth ${fmtMoney(total)}, ${pnl >= 0 ? 'up' : 'down'} ${fmtMoney(Math.abs(pnl))} (${fmtPct(Math.abs(basis ? pnl / basis : 0), 1)}) from what you paid.`,
        top ? `Largest position: ${top.h.symbol} at ${fmtPct(top.value / total, 0)} of the portfolio${top.value / total > 0.3 ? ' — a concentrated bet; one bad event there would hurt the whole portfolio' : ''}.` : '',
        !loading && rows.some((r) => r.stale) ? `No price for ${rows.filter((r) => r.stale).map((r) => r.h.symbol).join(', ')} — valued at cost. Set a manual price or add an API key.` : '',
        'Open the Risk tab to see how volatile this mix is and how much it could lose on a bad day.',
      ]} />
      <div className="grid lg:grid-cols-[1fr_240px] gap-2">
        <Section title="Holdings (edit in place)" right={<span className="flex gap-1 items-center" data-no-export="true">
          <Input value={sym} onChange={(e) => setSym(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Ticker (AAPL, BTC…)" className="w-32" />
          <Btn size="xs" onClick={add}>Add</Btn>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => importCsv(e.target.files?.[0])} />
          <Btn size="xs" variant="ghost" onClick={() => fileRef.current?.click()} title="CSV columns: symbol, quantity, cost, assetClass, kind, manualPrice, duration">Import CSV</Btn>
          <Btn size="xs" variant="ghost" onClick={() => downloadCsv(`holdings-${stamp()}`, rows.map((r) => ({ symbol: r.h.symbol, kind: r.h.kind, assetClass: r.h.assetClass, quantity: r.h.quantity, cost: r.h.cost, manualPrice: r.h.manualPrice ?? '', duration: r.h.duration ?? '', price: r.price, value: r.value, pnl: r.pnl })))}>Export</Btn>
        </span>}>
          <div className="overflow-auto">
            <table className="w-full text-[11px]">
              <thead className="text-[10px] uppercase text-muted"><tr>
                <th className="text-left font-normal">Ticker</th><th className="font-normal text-left">Class</th><th className="font-normal text-right">Qty</th><th className="font-normal text-right">Avg cost</th>
                <th className="font-normal text-right">Price</th><th className="font-normal text-right">Day</th><th className="font-normal text-right">Value</th><th className="font-normal text-right">P&L</th><th className="font-normal text-right">Weight <Info id="weight" /></th>
                <th className="font-normal text-right" title="Manual price override">Manual px</th><th className="font-normal text-right">Dur. <Info id="duration" /></th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.h.id} className="border-t border-line/40">
                    <td><button className="num text-accent hover:underline" onClick={() => useWorkspace.getState().openFunction('GP', { symbol: r.h.symbol, kind: r.h.kind })}>{r.h.symbol}</button>{r.demo && <span className="ml-1"><Badge tone="demo">demo</Badge></span>}</td>
                    <td><Select value={r.h.assetClass} onChange={(v) => edit(r.h, { assetClass: v })} options={CLASSES.map((c) => ({ value: c, label: c }))} /></td>
                    <td className="text-right">{numIn(r.h.quantity, (v) => edit(r.h, { quantity: v ?? 0 }))}</td>
                    <td className="text-right">{numIn(r.h.cost, (v) => edit(r.h, { cost: v ?? 0 }))}</td>
                    <td className={`text-right num ${r.stale ? 'text-muted' : ''}`}>{fmtPrice(r.price)}</td>
                    <td className={`text-right num ${signClass(r.dayPct)}`}>{fmtPct(r.dayPct, 2, true)}</td>
                    <td className="text-right num">{fmtMoney(r.value)}</td>
                    <td className={`text-right num ${signClass(r.pnl)}`}>{fmtMoney(r.pnl)} <span className="text-[10px]">({fmtPct(r.pnlPct, 0, true)})</span></td>
                    <td className="text-right num">{fmtPct(total ? r.value / total : 0, 1)}</td>
                    <td className="text-right">{numIn(r.h.manualPrice, (v) => edit(r.h, { manualPrice: v }), 'w-16', 'auto')}</td>
                    <td className="text-right">{r.h.assetClass === 'bond' ? numIn(r.h.duration, (v) => edit(r.h, { duration: v }), 'w-12', '6') : <span className="text-muted">—</span>}</td>
                    <td><button className="text-muted hover:text-down px-1" onClick={() => removeHolding(r.h.id)}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-muted mt-1">Holdings live only in this browser. Bond ETFs (TLT, IEF…) should use class "bond" with a duration for stress tests.</p>
        </Section>
        <ChartBox title="Allocation by asset class" info="allocation" height={220} name="allocation">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={byClass} dataKey="value" nameKey="name" innerRadius="45%" outerRadius="80%" paddingAngle={1} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                {byClass.map((_, i) => <Cell key={i} fill={RC.colors[i % RC.colors.length]} />)}
              </Pie>
              <Tooltip {...RC.tooltip} formatter={(v: number) => fmtMoney(v)} />
            </PieChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>
    </>
  );
}

function RiskTabs({ tab, rows, total }: { tab: Tab; rows: Row[]; total: number }) {
  const rf = useSettings((s) => s.riskFreeRate);
  const [conf, setConf] = useParam<string>('conf', '0.95');
  const priced = rows.filter((r) => r.h.assetClass !== 'cash');
  const secs = priced.map((r) => ({ symbol: r.h.symbol, kind: r.h.kind }) as Security);
  const hist = useData(secs.length ? `porthist:${secs.map((s) => s.symbol).join(',')}` : null, () => loadAligned(secs, BENCH, '1Y'), { maxAgeMs: 3_600_000 });
  const A = hist.data;
  const model = useMemo((): M | null => {
    if (!A || A.dates.length < 40) return null;
    const usable = priced.filter((r) => A.closes[r.h.symbol]);
    const val = usable.reduce((s, r) => s + r.value, 0);
    const w = usable.map((r) => r.value / val);
    const rets = usable.map((r) => simpleReturns(A.closes[r.h.symbol]));
    const bench = A.closes[BENCH.symbol] ? simpleReturns(A.closes[BENCH.symbol]) : undefined;
    // Portfolio return each day = weighted sum of asset returns (today's weights held constant).
    const port = rets[0].map((_, t) => rets.reduce((s, r, i) => s + w[i] * r[t], 0));
    const eq = [1]; port.forEach((r) => eq.push(eq[eq.length - 1] * (1 + r)));
    const dd = maxDrawdown(eq);
    const covD = covarianceMatrix(rets);
    const cov = covD.map((row) => row.map((x) => x * 252));
    const mu = rets.map((r) => mean(r) * 252);
    const corr = correlationMatrix(rets);
    const c = +conf;
    return {
      usable, w, rets, port, bench, eq, dd, cov, mu, corr, val,
      annRet: annualizedReturn(port), vol: annualizedVol(port), sh: sharpe(port, rf), so: sortino(port, rf), beta: bench ? calcBeta(port, bench) : undefined,
      hVaR: historicalVaR(port, c), hCVaR: historicalCVaR(port, c), pVaR: parametricVaR(port, c), pCVaR: parametricCVaR(port, c),
      betas: bench ? rets.map((r) => calcBeta(r, bench)) : rets.map(() => 1),
      rc: riskContributions(w, cov), assetVol: rets.map((r) => annualizedVol(r)),
    };
  }, [A, conf, rf, JSON.stringify(priced.map((r) => [r.h.symbol, r.value]))]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!secs.length) return <div className="text-muted p-3">Add holdings first.</div>;
  if (hist.error && !A) return <DataState error={hist.error} onRetry={hist.reload} what="price history" />;
  if (!model) return <div className="space-y-2"><div className="text-[11px] text-muted">Loading one year of daily prices for {secs.length + 1} securities…</div><Skeleton rows={10} /></div>;
  const demoHist = Object.values(A!.metas).some((m) => m.demo);
  const failed = Object.keys(A!.failed);
  const head = (
    <div className="flex gap-2 items-center text-[10px] text-muted flex-wrap">
      <span>Based on {model.port.length} daily returns ({A!.dates[0]} → {A!.dates[A!.dates.length - 1]}), using today's weights.</span>
      {demoHist && <Badge tone="demo" title="Some histories are DEMO data">DEMO history</Badge>}
      {failed.length > 0 && <span className="text-amber-300">No history for {failed.join(', ')} — excluded.</span>}
    </div>
  );
  if (tab === 'risk') return <><span>{head}</span><RiskView m={model} total={total} conf={conf} setConf={setConf} rf={rf} dates={A!.dates} /></>;
  if (tab === 'frontier') return <><span>{head}</span><Frontier m={model} rf={rf} /></>;
  return <Stress rows={rows} betas={Object.fromEntries(model.usable.map((r, i) => [r.h.symbol, model.betas[i]]))} total={total} />;
}

/** Everything the risk tabs compute from one year of aligned daily prices. */
interface M {
  usable: Row[]; w: number[]; rets: number[][]; port: number[]; bench?: number[]; eq: number[]; dd: ReturnType<typeof maxDrawdown>;
  cov: number[][]; mu: number[]; corr: number[][]; val: number; annRet: number; vol: number; sh: number; so: number; beta?: number;
  hVaR: number; hCVaR: number; pVaR: number; pCVaR: number; betas: number[]; rc: number[]; assetVol: number[];
}

function RiskView({ m, total, conf, setConf, rf, dates }: { m: M; total: number; conf: string; setConf: (v: string) => void; rf: number; dates: string[] }) {
  const c = +conf;
  const benchEq = m.bench ? (() => { const e = [1]; m.bench!.forEach((r) => e.push(e[e.length - 1] * (1 + r))); return e; })() : undefined;
  const chart = m.eq.map((v, i) => ({ d: dates[i], Portfolio: (v - 1) * 100, 'S&P 500 (SPY)': benchEq ? (benchEq[i] - 1) * 100 : undefined, Drawdown: m.dd.series[i] * 100 }));
  const syms = m.usable.map((r) => r.h.symbol);
  const topRc = m.rc.map((x, i) => ({ s: syms[i], rc: x, w: m.w[i] })).sort((a, b) => b.rc - a.rc);
  const lines = [
    `Over the past year this mix would have returned ${fmtPct(m.annRet, 1)} annualised with ${fmtPct(m.vol, 1)} volatility${isNum(m.beta) ? ` and a beta of ${m.beta.toFixed(2)} to the S&P 500 (it moves about ${m.beta.toFixed(1)}× as much as the market)` : ''}.`,
    `On a bad day (worst ${Math.round((1 - c) * 100)}% of days) you could expect to lose at least ${fmtMoney(m.hVaR * total)} (${fmtPct(m.hVaR, 1)}); when it's that bad, the average loss is ${fmtMoney(m.hCVaR * total)}.`,
    `The worst peak-to-trough fall was ${fmtPct(-m.dd.maxDD, 1)}. Sharpe ratio ${m.sh.toFixed(2)} (${m.sh > 1 ? 'good' : m.sh > 0.5 ? 'average' : 'poor'} return per unit of risk).`,
    topRc[0] ? `${topRc[0].s} is ${fmtPct(topRc[0].w, 0)} of the money but ${fmtPct(topRc[0].rc, 0)} of the risk${topRc[0].rc > topRc[0].w * 1.5 ? ' — it dominates how the portfolio behaves' : ''}.` : '',
  ];
  const steps = [
    { label: 'Daily portfolio return', formula: 'rₚ = Σ wᵢ · rᵢ', value: `${m.port.length} days`, explain: 'Weighted average of each holding\'s daily return.' },
    { label: 'Annualised volatility', formula: 'σ_daily × √252', substituted: `${fmtPct(m.vol / Math.sqrt(252), 3)} × 15.87`, value: fmtPct(m.vol, 2) },
    { label: 'Sharpe ratio', formula: '(annual return − rf) / annual vol', substituted: `(${fmtPct(m.annRet, 2)} − ${fmtPct(rf, 2)}) / ${fmtPct(m.vol, 2)}`, value: m.sh.toFixed(2) },
    { label: `Historical VaR (${Math.round(c * 100)}%)`, formula: `−(${Math.round((1 - c) * 100)}th percentile of daily returns)`, value: fmtPct(m.hVaR, 2), explain: 'Read straight off the past: sort all days, pick the cut-off.' },
    { label: `Parametric VaR (${Math.round(c * 100)}%)`, formula: '−(μ + z·σ), z = normInv(1 − conf)', value: fmtPct(m.pVaR, 2), explain: 'Assumes a bell curve; usually understates extreme days.' },
    { label: 'CVaR / expected shortfall', formula: 'average of returns worse than VaR', value: fmtPct(m.hCVaR, 2) },
    ...(isNum(m.beta) ? [{ label: 'Beta vs SPY', formula: 'cov(rₚ, r_mkt) / var(r_mkt)', value: m.beta.toFixed(3) }] : []),
  ];
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 border border-line rounded p-2">
        <Stat label="Ann. return" info="return" value={fmtPct(m.annRet, 1)} valueClass={signClass(m.annRet)} />
        <Stat label="Volatility" info="ann-vol" value={fmtPct(m.vol, 1)} />
        <Stat label="Beta" info="beta" value={isNum(m.beta) ? m.beta.toFixed(2) : '—'} />
        <Stat label="Sharpe" info="sharpe" value={m.sh.toFixed(2)} />
        <Stat label="Sortino" info="sortino" value={m.so.toFixed(2)} />
        <Stat label="Max drawdown" info="max-drawdown" value={fmtPct(m.dd.maxDD, 1)} valueClass="text-down" />
      </div>
      <Summary lines={lines} />
      <Section title="Value at Risk (1 day)" info="var" right={<Select value={conf} onChange={setConf} options={[{ value: '0.9', label: '90%' }, { value: '0.95', label: '95%' }, { value: '0.99', label: '99%' }]} />}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Stat label="Historical VaR" info="historical-var" value={fmtMoney(m.hVaR * total)} sub={fmtPct(m.hVaR, 2)} />
          <Stat label="Historical CVaR" info="cvar" value={fmtMoney(m.hCVaR * total)} sub={fmtPct(m.hCVaR, 2)} />
          <Stat label="Parametric VaR" info="parametric-var" value={fmtMoney(m.pVaR * total)} sub={fmtPct(m.pVaR, 2)} />
          <Stat label="Parametric CVaR" info="cvar" value={fmtMoney(m.pCVaR * total)} sub={fmtPct(m.pCVaR, 2)} />
        </div>
      </Section>
      <div className="grid lg:grid-cols-2 gap-2">
        <ChartBox title="Growth vs S&P 500 (%)" info="benchmark" height={200} name="port-growth">
          <ResponsiveContainer>
            <LineChart data={chart}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="d" {...RC.axis} minTickGap={50} />
              <YAxis {...RC.axis} unit="%" width={44} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(2)}%`} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Line dataKey="Portfolio" stroke={RC.colors[0]} dot={false} strokeWidth={2} />
              <Line dataKey="S&P 500 (SPY)" stroke={RC.colors[1]} dot={false} strokeWidth={1.2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartBox>
        <ChartBox title="Drawdown (% below previous high)" info="drawdown" height={200} name="port-drawdown">
          <ResponsiveContainer>
            <AreaChart data={chart}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="d" {...RC.axis} minTickGap={50} />
              <YAxis {...RC.axis} unit="%" width={44} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(2)}%`} />
              <Area dataKey="Drawdown" stroke="#f43f5e" fill="rgba(244,63,94,0.25)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>
      <div className="grid lg:grid-cols-2 gap-2">
        <Section title="Correlation matrix (daily returns)" info="correlation">
          <div className="overflow-auto">
            <table className="text-[11px] num">
              <thead><tr><th />{syms.map((s) => <th key={s} className="px-1 font-normal text-muted">{s}</th>)}</tr></thead>
              <tbody>{m.corr.map((row, i) => (
                <tr key={i}><td className="pr-1 text-muted">{syms[i]}</td>{row.map((v, j) => <td key={j} className="px-1.5 py-0.5 text-center" style={{ background: heatColor(v - 0.0001, 1) }}>{v.toFixed(2)}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
          <p className="text-[10px] text-muted mt-1">+1 = always move together, 0 = unrelated, −1 = opposite. Low correlations are what make diversification work.</p>
        </Section>
        <ChartBox title="Share of money vs share of risk" info="risk-contribution" height={Math.max(160, syms.length * 26)} name="risk-contrib">
          <ResponsiveContainer>
            <BarChart data={topRc.map((x) => ({ s: x.s, Weight: x.w * 100, 'Risk share': x.rc * 100 }))} layout="vertical">
              <CartesianGrid stroke={RC.grid} horizontal={false} />
              <XAxis type="number" {...RC.axis} unit="%" />
              <YAxis type="category" dataKey="s" {...RC.axis} width={48} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(1)}%`} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="Weight" fill="#3a4756" />
              <Bar dataKey="Risk share" fill={RC.colors[0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>
      <DataTable csvName="holding-risk" rows={m.usable.map((r, i) => ({ s: r.h.symbol, w: m.w[i], vol: m.assetVol[i], beta: m.betas[i], rc: m.rc[i], ret: m.mu[i] }))} rowKey={(r) => r.s} columns={[
        { key: 's', label: 'Holding', align: 'left', value: (r) => r.s },
        { key: 'w', label: 'Weight', info: 'weight', value: (r) => r.w, render: (r) => <span className="num">{fmtPct(r.w, 1)}</span> },
        { key: 'ret', label: 'Ann. return', value: (r) => r.ret, render: (r) => <span className={`num ${signClass(r.ret)}`}>{fmtPct(r.ret, 1)}</span> },
        { key: 'vol', label: 'Volatility', info: 'ann-vol', value: (r) => r.vol, render: (r) => <span className="num">{fmtPct(r.vol, 1)}</span> },
        { key: 'beta', label: 'Beta', info: 'beta', value: (r) => r.beta, render: (r) => <span className="num">{fmtNum(r.beta, 2)}</span> },
        { key: 'rc', label: 'Risk share', info: 'risk-contribution', value: (r) => r.rc, render: (r) => <span className="num text-accent">{fmtPct(r.rc, 1)}</span> },
      ]} />
      <Steps steps={steps} title="How the risk numbers are calculated" />
      <LearnNote title="Reading risk">Volatility says how bumpy the ride is; <b>VaR</b> turns that into dollars on a bad day; <b>CVaR</b> says how bad the bad days get; <b>max drawdown</b> is the pain you'd actually have sat through. All are measured on the past year — the future can be worse.</LearnNote>
    </div>
  );
}

function Frontier({ m, rf }: { m: M; rf: number }) {
  const syms = m.usable.map((r) => r.h.symbol);
  const ef = useMemo(() => (syms.length >= 2 ? efficientFrontier(m.mu, m.cov, rf, 25) : null), [m, rf]); // eslint-disable-line react-hooks/exhaustive-deps
  const cloud = useMemo(() => (syms.length >= 2 ? randomPortfolios(m.mu, m.cov, 1200, rf) : []), [m, rf]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ef) return <div className="text-muted p-3">Need at least two holdings with price history.</div>;
  const cur = portfolioStats(m.w, m.mu, m.cov, rf);
  const pt = (x: { vol: number; ret: number }) => ({ vol: +(x.vol * 100).toFixed(2), ret: +(x.ret * 100).toFixed(2) });
  return (
    <div className="space-y-2">
      <Summary lines={[
        `Your current mix: ${fmtPct(cur.ret, 1)} expected return for ${fmtPct(cur.vol, 1)} risk (Sharpe ${cur.sharpe.toFixed(2)}), using last year's returns as the estimate.`,
        `The maximum-Sharpe mix of the same assets: ${fmtPct(ef.maxSharpe.ret, 1)} for ${fmtPct(ef.maxSharpe.vol, 1)} risk (Sharpe ${ef.maxSharpe.sharpe.toFixed(2)}). The lowest-risk mix: ${fmtPct(ef.minVar.vol, 1)} volatility.`,
        'Big caveat: one year of past returns is a very noisy guess of future returns, so optimal weights jump around a lot. Use this to understand trade-offs, not as a recipe.',
      ]} />
      <ChartBox title="Risk (x) vs return (y): random mixes, efficient frontier, and your portfolio" info="efficient-frontier" height={300} name="frontier">
        <ResponsiveContainer>
          <ScatterChart margin={{ right: 10 }}>
            <CartesianGrid stroke={RC.grid} />
            <XAxis type="number" dataKey="vol" name="Volatility" unit="%" {...RC.axis} domain={['auto', 'auto']} />
            <YAxis type="number" dataKey="ret" name="Return" unit="%" {...RC.axis} width={44} domain={['auto', 'auto']} />
            <ZAxis range={[12, 12]} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => `${v}%`} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Scatter name="Random portfolios" data={cloud.map(pt)} fill="#3a4756" />
            <Scatter name="Efficient frontier" data={ef.frontier.map(pt)} fill={RC.colors[1]} line={{ stroke: RC.colors[1] }} />
            <Scatter name="Min variance" data={[pt(ef.minVar)]} fill={RC.colors[3]} shape="diamond" />
            <Scatter name="Max Sharpe" data={[pt(ef.maxSharpe)]} fill={RC.colors[2]} shape="star" />
            <Scatter name="Your portfolio" data={[pt(cur)]} fill={RC.colors[0]} shape="triangle" />
          </ScatterChart>
        </ResponsiveContainer>
      </ChartBox>
      <DataTable csvName="frontier-weights" rows={syms.map((s, i) => ({ s, cur: m.w[i], mv: ef.minVar.weights[i], ms: ef.maxSharpe.weights[i] }))} rowKey={(r) => r.s} columns={[
        { key: 's', label: 'Asset', align: 'left', value: (r) => r.s },
        { key: 'cur', label: 'Your weight', value: (r) => r.cur, render: (r) => <span className="num">{fmtPct(r.cur, 1)}</span> },
        { key: 'mv', label: 'Min variance', info: 'min-variance', value: (r) => r.mv, render: (r) => <span className="num">{fmtPct(r.mv, 1)}</span> },
        { key: 'ms', label: 'Max Sharpe', info: 'max-sharpe', value: (r) => r.ms, render: (r) => <span className="num text-accent">{fmtPct(r.ms, 1)}</span> },
      ]} />
      <LearnNote title="The efficient frontier">Each grey dot is one way to split your money between these assets. The cyan curve is the best return available for each level of risk — anything below it is "inefficient". Long-only (no short selling), estimated from daily returns over one year.</LearnNote>
    </div>
  );
}

function Stress({ rows, betas, total }: { rows: Row[]; betas: Record<string, number>; total: number }) {
  const hs = rows.map((r) => ({ value: r.value, assetClass: r.h.assetClass, beta: betas[r.h.symbol], duration: r.h.duration }));
  const res = STRESS_SCENARIOS.map((sc) => ({ sc, ...applyStress(hs, sc) }));
  const worst = res.reduce((a, b) => (b.total < a.total ? b : a));
  return (
    <div className="space-y-2">
      <Summary lines={[
        `Worst scenario for this portfolio: "${worst.sc.name}", losing about ${fmtMoney(-worst.total)} (${fmtPct(-worst.totalPct, 1)}).`,
        'Stress tests are "what-if" shocks based on past crises, not forecasts. Equity moves are scaled by each stock\'s beta; bonds move by −duration × the rate change.',
      ]} />
      <DataTable csvName="stress-tests" rows={res} rowKey={(r) => r.sc.id} columns={[
        { key: 'n', label: 'Scenario', align: 'left', value: (r) => r.sc.name, render: (r) => <span className="text-zinc-100">{r.sc.name}</span> },
        { key: 'd', label: 'What happens', align: 'left', value: (r) => r.sc.description, render: (r) => <span className="text-zinc-400 text-[10px] whitespace-normal inline-block max-w-[360px]">{r.sc.description}</span> },
        { key: 'p', label: 'P&L', value: (r) => r.total, render: (r) => <span className={`num ${signClass(r.total)}`}>{fmtMoney(r.total)}</span> },
        { key: 'pp', label: '% of portfolio', value: (r) => r.totalPct, render: (r) => <span className={`num ${signClass(r.totalPct)}`}>{fmtPct(r.totalPct, 1, true)}</span>, bg: (r) => heatColor(r.totalPct, 0.3) },
        { key: 'after', label: 'Value after', value: (r) => total + r.total, render: (r) => <span className="num">{fmtMoney(total + r.total)}</span> },
      ]} />
      <Section title={`Detail: ${worst.sc.name}`} info="stress-test">
        <div className="grid sm:grid-cols-2 gap-x-6">
          {rows.map((r, i) => <div key={r.h.id} className="flex justify-between text-[11px] border-b border-line/30 py-0.5"><span>{r.h.symbol} <span className="text-muted">({r.h.assetClass}{r.h.assetClass === 'equity' && isNum(betas[r.h.symbol]) ? `, β ${betas[r.h.symbol].toFixed(2)}` : ''})</span></span><span className={`num ${signClass(worst.perHolding[i].pnl)}`}>{fmtPct(worst.perHolding[i].pct, 1, true)} · {fmtMoney(worst.perHolding[i].pnl)}</span></div>)}
        </div>
      </Section>
      <LearnNote title="Why stress test?">Volatility and VaR are measured in normal times. Crises are when correlations jump towards 1 and everything falls together. Ask: could I live with the worst row in this table — financially and emotionally — without selling at the bottom?</LearnNote>
    </div>
  );
}
