/**
 * BT — backtester: replay a simple trading rule on history and compare it
 * with buying and holding, after trading costs, with a plain-English verdict.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, AreaChart, Area } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { useSettings } from '../../store/settings';
import { runBacktest, backtestVerdict, type StrategySpec, type BacktestStats } from '../../lib/quant/backtest';
import { guessKind } from '../../lib/data/universe';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Section, Tabs, Field, NumInput, Select, Badge, Input } from '../../components/ui';
import { Skeleton, DataState, SourceBadge } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { fmtPct, fmtPrice, isNum } from '../../lib/format';
import { useSec } from '../shared';
import { loadAligned } from './history';
import type { Range } from '../../lib/data/types';

type T = StrategySpec['type'];
const NAMES: Record<T, string> = { buy_hold: 'Buy & hold', sma_cross: 'Moving-average crossover', rsi: 'RSI mean reversion', momentum: 'Momentum (trend)', rebalance: 'Fixed-weight rebalancing' };
const WHY: Record<T, string> = {
  buy_hold: 'Buy on day one and never sell. The baseline every strategy must beat.',
  sma_cross: 'Own the asset while its short-term average price is above its long-term average (an uptrend); sit in cash otherwise. Aims to dodge long bear markets.',
  rsi: 'Buy when RSI says the asset is oversold (fell too far, too fast) and sell when overbought. Works in choppy markets, struggles in strong trends.',
  momentum: 'Hold while the price is up more than a threshold over the look-back window. Rides trends, exits after falls.',
  rebalance: 'Keep fixed weights (e.g. 60% stocks / 40% bonds) and reset them on a schedule — selling what rose, buying what fell.',
};

export default function BT() {
  const sec = useSec({ symbol: 'SPY', kind: 'equity' });
  const rf = useSettings((s) => s.riskFreeRate);
  const [type, setType] = useParam<T>('type', 'sma_cross');
  const [range, setRange] = useParam<Range>('range', '5Y');
  const [cost, setCost] = useParam<number>('cost', 5);
  const [fast, setFast] = useParam<number>('fast', 50);
  const [slow, setSlow] = useParam<number>('slow', 200);
  const [rsiP, setRsiP] = useParam<number>('rsiP', 14);
  const [buyB, setBuyB] = useParam<number>('buyB', 30);
  const [sellA, setSellA] = useParam<number>('sellA', 70);
  const [look, setLook] = useParam<number>('look', 126);
  const [thr, setThr] = useParam<number>('thr', 0);
  const [mix, setMix] = useParam<string>('mix', 'SPY:60, TLT:40');
  const [every, setEvery] = useParam<number>('every', 63);

  const assets = useMemo(() => (type === 'rebalance' ? mix.split(',').map((p) => p.trim().split(':')).filter((x) => x[0]).map(([s, w]) => ({ symbol: s.trim().toUpperCase(), w: (+w || 0) / 100 })) : [{ symbol: sec.symbol, w: 1 }]), [type, mix, sec.symbol]);
  const secs = assets.map((a) => ({ symbol: a.symbol, kind: a.symbol === sec.symbol ? sec.kind : guessKind(a.symbol) }));
  const hist = useData(`bt:${secs.map((s) => s.symbol).join(',')}:${range}`, () => loadAligned(secs.slice(1), secs[0], range), { maxAgeMs: 3_600_000 });

  const spec: StrategySpec = type === 'buy_hold' ? { type } : type === 'sma_cross' ? { type, fast, slow } : type === 'rsi' ? { type, period: rsiP, buyBelow: buyB, sellAbove: sellA } : type === 'momentum' ? { type, lookback: look, threshold: thr } : { type, weights: assets.map((a) => a.w / (assets.reduce((s, x) => s + x.w, 0) || 1)), everyDays: every };
  const res = useMemo(() => {
    const A = hist.data;
    if (!A || A.dates.length < 60) return null;
    const prices = secs.map((s) => A.closes[s.symbol]).filter(Boolean);
    if (prices.length !== secs.length) return null;
    return runBacktest({ dates: A.dates, prices, strategy: spec, costBps: cost, rf });
  }, [hist.data, JSON.stringify(spec), cost, rf]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = NAMES[type];
  const verdict = res ? backtestVerdict(res, name) : [];
  const chart = res ? res.dates.map((d, i) => ({ d, Strategy: res.equity[i] * 10000, Benchmark: res.benchmark[i] * 10000, Drawdown: res.drawdown[i] * 100, Invested: res.position[i] * 100 })) : [];
  const metas = hist.data ? Object.values(hist.data.metas) : [];

  return (
    <div className="p-2 space-y-2">
      <div className="flex flex-wrap gap-2 items-center">
        <Select value={type} onChange={setType} options={(Object.keys(NAMES) as T[]).map((k) => ({ value: k, label: NAMES[k] }))} />
        <Tabs value={range} onChange={setRange} options={(['1Y', '2Y', '5Y', 'MAX'] as Range[]).map((r) => ({ value: r, label: r }))} />
        <span className="text-[10px] text-muted">{type === 'rebalance' ? 'Assets set below' : <>Asset <span className="num text-accent">{sec.symbol}</span> (change via the panel ticker)</>}</span>
        <span className="ml-auto flex gap-1">{metas.some((m) => m.demo) && <Badge tone="demo">DEMO prices</Badge>}{metas[0] && <SourceBadge meta={metas[0]} compact />}</span>
      </div>
      <div className="text-[11px] text-zinc-400 border-l-2 border-accent/50 pl-2">{WHY[type]}</div>
      <Section title="Rules">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {type === 'sma_cross' && <><Field label="Fast average (days)" info="sma"><NumInput value={fast} min={2} onChange={(v) => setFast(Math.max(2, Math.round(v)))} /></Field><Field label="Slow average (days)" info="ma-crossover"><NumInput value={slow} min={3} onChange={(v) => setSlow(Math.max(fast + 1, Math.round(v)))} /></Field></>}
          {type === 'rsi' && <><Field label="RSI period" info="rsi"><NumInput value={rsiP} onChange={(v) => setRsiP(Math.max(2, Math.round(v)))} /></Field><Field label="Buy below" info="overbought"><NumInput value={buyB} onChange={setBuyB} /></Field><Field label="Sell above"><NumInput value={sellA} onChange={setSellA} /></Field></>}
          {type === 'momentum' && <><Field label="Look-back (days)" info="momentum"><NumInput value={look} onChange={(v) => setLook(Math.max(5, Math.round(v)))} /></Field><Field label="Hold if return >" info="roc"><NumInput pct value={thr} onChange={setThr} /></Field></>}
          {type === 'rebalance' && <><Field label="Assets and % weights" info="rebalancing" className="col-span-2"><Input value={mix} onChange={(e) => setMix(e.target.value)} placeholder="SPY:60, TLT:40" /></Field><Field label="Rebalance every"><Select value={String(every)} onChange={(v) => setEvery(+v)} options={[{ value: '21', label: 'Month (21d)' }, { value: '63', label: 'Quarter (63d)' }, { value: '252', label: 'Year (252d)' }]} /></Field></>}
          <Field label="Trading cost (bps)" info="trading-costs" hint="per trade, each way"><NumInput value={cost} min={0} onChange={(v) => setCost(Math.max(0, v))} /></Field>
        </div>
      </Section>
      {hist.error && !hist.data ? <DataState error={hist.error} onRetry={hist.reload} what="price history" /> : !res ? (hist.data ? <div className="text-muted text-[11px]">Not enough price history{Object.keys(hist.data.failed).length ? ` (failed: ${Object.keys(hist.data.failed).join(', ')})` : ''}.</div> : <Skeleton rows={10} />) : (
        <>
          <Summary lines={verdict} />
          <ChartBox title={`Growth of $10,000: ${name} vs ${type === 'rebalance' ? 'equal-weight buy & hold' : `buy & hold ${sec.symbol}`}`} info="equity-curve" height={230} name="backtest">
            <ResponsiveContainer>
              <LineChart data={chart}>
                <CartesianGrid stroke={RC.grid} />
                <XAxis dataKey="d" {...RC.axis} minTickGap={60} />
                <YAxis {...RC.axis} width={56} tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`} domain={['auto', 'auto']} scale="log" />
                <Tooltip {...RC.tooltip} formatter={(v: number) => fmtPrice(v)} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line dataKey="Strategy" stroke={RC.colors[0]} dot={false} strokeWidth={2} />
                <Line dataKey="Benchmark" stroke={RC.colors[1]} dot={false} strokeWidth={1.2} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
          <div className="grid lg:grid-cols-2 gap-2">
            <ChartBox title="Strategy drawdown (%)" info="drawdown" height={140} name="bt-dd">
              <ResponsiveContainer><AreaChart data={chart}><CartesianGrid stroke={RC.grid} /><XAxis dataKey="d" {...RC.axis} minTickGap={60} /><YAxis {...RC.axis} unit="%" width={40} /><Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(1)}%`} /><Area dataKey="Drawdown" stroke="#f43f5e" fill="rgba(244,63,94,0.25)" /></AreaChart></ResponsiveContainer>
            </ChartBox>
            <ChartBox title="Invested (% of money in the market)" info="exposure" height={140} name="bt-pos">
              <ResponsiveContainer><AreaChart data={chart}><CartesianGrid stroke={RC.grid} /><XAxis dataKey="d" {...RC.axis} minTickGap={60} /><YAxis {...RC.axis} unit="%" width={40} domain={[0, 100]} /><Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(0)}%`} /><Area type="stepAfter" dataKey="Invested" stroke={RC.colors[3]} fill="rgba(163,230,53,0.2)" /></AreaChart></ResponsiveContainer>
            </ChartBox>
          </div>
          <Section title="Statistics">
            <StatsTable s={res.stats} b={res.benchStats} />
          </Section>
          {res.trades.length > 0 && type !== 'rebalance' && (
            <Section title={`Trades (${res.trades.length})`}>
              <DataTable csvName="backtest-trades" rows={res.trades} rowKey={(t, i) => `${t.date}${i}`} maxHeight={180} columns={[
                { key: 'd', label: 'Date', align: 'left', value: (t) => t.date },
                { key: 'a', label: 'Action', align: 'left', value: (t) => t.action, render: (t) => <span className={t.action === 'BUY' ? 'text-up' : 'text-down'}>{t.action}</span> },
                { key: 'p', label: 'Price', value: (t) => t.price, render: (t) => <span className="num">{fmtPrice(t.price)}</span> },
              ]} />
            </Section>
          )}
        </>
      )}
      <LearnNote title="Backtesting honestly">Signals are computed at each day's close and traded the <b>next</b> day, so the test never uses information it couldn't have had (no look-ahead <Info id="lookahead" />). Costs are charged on every trade. Even so, a rule that worked in the past can fail in the future — especially if you tweaked its settings until it looked good (<b>overfitting</b> <Info id="overfitting" />).</LearnNote>
    </div>
  );
}

function StatsTable({ s, b }: { s: BacktestStats; b: BacktestStats }) {
  const rows: { k: keyof BacktestStats; label: string; info?: string; f: (x: number) => string; higher?: boolean }[] = [
    { k: 'totalReturn', label: 'Total return', info: 'return', f: (x) => fmtPct(x, 1), higher: true },
    { k: 'cagr', label: 'CAGR', info: 'cagr', f: (x) => fmtPct(x, 2), higher: true },
    { k: 'vol', label: 'Volatility', info: 'ann-vol', f: (x) => fmtPct(x, 1), higher: false },
    { k: 'sharpe', label: 'Sharpe', info: 'sharpe', f: (x) => x.toFixed(2), higher: true },
    { k: 'sortino', label: 'Sortino', info: 'sortino', f: (x) => x.toFixed(2), higher: true },
    { k: 'maxDD', label: 'Max drawdown', info: 'max-drawdown', f: (x) => fmtPct(x, 1), higher: true },
    { k: 'exposure', label: 'Time invested', info: 'exposure', f: (x) => fmtPct(x, 0) },
    { k: 'trades', label: 'Trades', f: (x) => String(x) },
    { k: 'winRate', label: 'Win rate', info: 'win-rate', f: (x) => fmtPct(x, 0) },
    { k: 'bestDay', label: 'Best day', f: (x) => fmtPct(x, 2) },
    { k: 'worstDay', label: 'Worst day', f: (x) => fmtPct(x, 2) },
  ];
  return (
    <table className="w-full text-[11px]">
      <thead className="text-[10px] uppercase text-muted"><tr><th className="text-left font-normal">Metric</th><th className="text-right font-normal">Strategy</th><th className="text-right font-normal">Benchmark</th></tr></thead>
      <tbody>{rows.map((r) => {
        const a = s[r.k], c = b[r.k];
        const better = r.higher === undefined || !isNum(a) || !isNum(c) ? undefined : r.higher ? a > c : a < c;
        return <tr key={r.k} className="border-t border-line/40"><td className="py-0.5"><span className="inline-flex items-center gap-1">{r.label}{r.info && <Info id={r.info} />}</span></td>
          <td className={`text-right num ${better === undefined ? '' : better ? 'text-up' : 'text-down'}`}>{isNum(a) ? r.f(a) : '—'}</td><td className="text-right num text-zinc-400">{isNum(c) ? r.f(c) : '—'}</td></tr>;
      })}</tbody>
    </table>
  );
}
