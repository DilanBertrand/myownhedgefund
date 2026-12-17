/**
 * FXC — FX cross-rate matrix from ECB reference rates, with the daily change
 * heatmap, a dollar index (DXY) computed from its official formula and a chart.
 */
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { fx } from '../../lib/data/market';
import { crossMatrix, dxyFromRates } from '../../lib/quant/fx';
import { isoDate, daysAgo } from '../../lib/data/util';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Stat, Select, Badge } from '../../components/ui';
import { DataState, Skeleton } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { useWorkspace } from '../../store/workspace';
import { heatColor, fmtPct, signClass } from '../../lib/format';
import { downloadCsv, stamp } from '../../lib/export';

const CCYS = ['USD', 'EUR', 'JPY', 'GBP', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY', 'SEK'];
const fmtR = (x: number) => (x >= 100 ? x.toFixed(2) : x >= 10 ? x.toFixed(3) : x.toFixed(4));

export default function FXC() {
  const now = useData('fx:latest:USD', () => fx.latest('USD'), { maxAgeMs: 3_600_000 });
  const prevDate = now.data ? isoDate(new Date(Date.parse(now.data.date) - 864e5 * (new Date(now.data.date).getUTCDay() === 1 ? 3 : 1))) : null;
  const prev = useData(prevDate ? `fx:${prevDate}` : null, () => fx.onDate(prevDate!, 'USD'), { maxAgeMs: 86_400_000 });
  const [pair, setPair] = useParam<string>('pair', 'EURUSD');
  const series = useData(`fx:ts:${pair}`, () => fx.timeSeries(pair.slice(0, 3), pair.slice(3), isoDate(daysAgo(365))), { maxAgeMs: 6 * 3_600_000 });
  if (now.error && !now.data) return <div className="p-2"><DataState error={now.error} onRetry={now.reload} what="ECB exchange rates (Frankfurter)" /></div>;
  if (!now.data) return <div className="p-2"><Skeleton rows={10} /></div>;
  const r: Record<string, number> = { ...now.data.rates, USD: 1 };
  const p: Record<string, number> | undefined = prev.data ? { ...prev.data.rates, USD: 1 } : undefined;
  const m = crossMatrix(r, CCYS), mp = p ? crossMatrix(p, CCYS) : undefined;
  const dxy = dxyFromRates(r), dxyP = p ? dxyFromRates(p) : undefined;
  const usdMoves = CCYS.slice(1).map((c) => ({ c, chg: p ? p[c] / r[c] - 1 : 0 })); // + = currency strengthened vs USD
  const best = [...usdMoves].sort((a, b) => b.chg - a.chg)[0], worst = [...usdMoves].sort((a, b) => a.chg - b.chg)[0];

  return (
    <div className="p-2 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-line rounded p-2">
        <Stat label="Dollar index (DXY, computed)" info="dxy" value={dxy.toFixed(2)} sub={dxyP ? <span className={signClass(dxy - dxyP)}>{fmtPct(dxy / dxyP - 1, 2, true)} vs {prevDate}</span> : undefined} />
        <Stat label="EUR/USD" info="fx-rate" value={fmtR(1 / r.EUR)} />
        <Stat label="USD/JPY" value={fmtR(r.JPY)} />
        <Stat label="Rates date" info="ecb-fix" value={now.data.date} sub="ECB reference, ~16:00 CET" />
      </div>
      <Summary lines={[
        dxyP ? `The dollar ${dxy > dxyP ? 'strengthened' : 'weakened'} ${fmtPct(Math.abs(dxy / dxyP - 1), 2)} against major currencies on the day (DXY ${dxy.toFixed(2)}).` : `The dollar index (DXY) is ${dxy.toFixed(2)}.`,
        p ? `Strongest vs USD: ${best.c} (${fmtPct(best.chg, 2, true)}); weakest: ${worst.c} (${fmtPct(worst.chg, 2, true)}).` : '',
        'These are once-a-day official reference rates, not live trading prices.',
      ]} />
      <div className="overflow-auto">
        <table className="text-[11px] num w-full">
          <thead><tr><th className="text-left text-muted font-normal px-1">1 unit of ↓ in →</th>{CCYS.map((c) => <th key={c} className="px-1 text-right text-muted font-normal">{c}</th>)}</tr></thead>
          <tbody>{CCYS.map((b, i) => (
            <tr key={b} className="border-t border-line/40">
              <td className="px-1 text-accent">{b}</td>
              {CCYS.map((q, j) => {
                const chg = mp ? m[i][j] / mp[i][j] - 1 : undefined;
                return <td key={q} className={`px-1 text-right ${i === j ? 'text-muted' : 'cursor-pointer hover:outline hover:outline-1 hover:outline-accent'}`} style={{ background: i !== j && chg !== undefined ? heatColor(chg, 0.01) : undefined }}
                  title={i !== j ? `${b}${q}: ${fmtR(m[i][j])}${chg !== undefined ? ` (${fmtPct(chg, 2, true)} 1d)` : ''} — click to chart` : undefined}
                  onClick={() => i !== j && setPair(b + q)}>{i === j ? '—' : fmtR(m[i][j])}</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="flex justify-between text-[10px] text-muted"><span>Cell = how many units of the column currency one unit of the row currency buys. Colour = 1-day change.</span><button className="hover:text-accent" onClick={() => downloadCsv(`fx-matrix-${stamp()}`, CCYS.map((b, i) => ({ base: b, ...Object.fromEntries(CCYS.map((q, j) => [q, m[i][j]])) })))}>⭳ CSV</button></div>
      <ChartBox title={<span className="inline-flex items-center gap-1">1-year chart <Select value={pair} onChange={setPair} options={[...new Set([pair, 'EURUSD', 'USDJPY', 'GBPUSD', 'USDCHF', 'AUDUSD', 'USDCAD', 'USDCNY', 'EURGBP', 'EURJPY'])].map((x) => ({ value: x, label: `${x.slice(0, 3)}/${x.slice(3)}` }))} /></span>} info="cross-rate" height={200} name={`fx-${pair}`}
        right={<button className="text-[10px] text-muted hover:text-accent" onClick={() => useWorkspace.getState().openFunction('GP', { symbol: pair, kind: 'fx' })}>Open in GP</button>}>
        {series.data ? (
          <ResponsiveContainer>
            <LineChart data={series.data.map((x) => ({ d: x.date, v: x.value }))}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="d" {...RC.axis} minTickGap={50} />
              <YAxis {...RC.axis} width={50} domain={['auto', 'auto']} tickFormatter={fmtR} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => fmtR(v)} />
              <Line dataKey="v" stroke={RC.colors[0]} dot={false} name={pair} />
            </LineChart>
          </ResponsiveContainer>
        ) : series.error ? <DataState error={series.error} onRetry={series.reload} /> : <Skeleton rows={5} />}
      </ChartBox>
      <div className="text-[10px] text-muted">Source: European Central Bank via Frankfurter (no key) <Badge tone="ok">live</Badge> <Info id="ecb-fix" /></div>
      <LearnNote title="Reading FX">EUR/USD = 1.08 means one euro buys 1.08 dollars. If it rises, the euro strengthened (or the dollar weakened). A strong dollar makes US exports dearer and cuts the dollar value of US companies' foreign profits.</LearnNote>
    </div>
  );
}
