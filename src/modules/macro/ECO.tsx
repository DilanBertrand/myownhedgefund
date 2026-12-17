/**
 * ECO — key US economic indicators with "why it matters" notes, a large
 * chart for the selected series and a plain-English read of the economy.
 */
import { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts';
import { useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { getMacro, MACRO_SERIES, type MacroDef } from '../../lib/data/market';
import { Summary, LearnNote } from '../../components/learn';
import { Tabs, Badge } from '../../components/ui';
import { SourceBadge, DataState, Skeleton } from '../../components/data';
import { ChartBox, RC } from '../../components/ChartBox';
import { Sparkline } from '../../components/Sparkline';
import { fmtCompact, isNum, signClass } from '../../lib/format';
import type { SeriesPoint, Sourced } from '../../lib/data/types';

const GLOSS: Record<string, string> = { CPI: 'cpi', UNRATE: 'unemployment', FEDFUNDS: 'fed-funds', GDP: 'gdp', M2: 'm2', PAYROLLS: 'payrolls', RETAIL: 'retail-sales', WTI: 'inflation' };
const fmtV = (d: MacroDef, v?: number) => (!isNum(v) ? '—' : d.unit === '%' || d.transform === 'yoy' ? `${v.toFixed(2)}%` : d.unit === '$' ? `$${v.toFixed(2)}` : fmtCompact(v, 2));

function useAll() {
  return MACRO_SERIES.map((d) => ({ d, s: useData(`macro:${d.id}`, () => getMacro(d), { maxAgeMs: 6 * 3_600_000 }) })); // eslint-disable-line react-hooks/rules-of-hooks
}

export default function ECO() {
  const all = useAll();
  const [sel, setSel] = useParam<string>('series', 'CPI');
  const [range, setRange] = useParam<'5Y' | '10Y' | 'MAX'>('range', '10Y');
  const cur = all.find((x) => x.d.id === sel) ?? all[0];
  const get = (id: string) => all.find((x) => x.d.id === id)?.s.data?.data;
  const last = (s?: SeriesPoint[]) => s?.[s.length - 1]?.value;
  const ago = (s: SeriesPoint[] | undefined, months: number) => { if (!s?.length) return undefined; const t = new Date(s[s.length - 1].date); t.setUTCMonth(t.getUTCMonth() - months); const iso = t.toISOString().slice(0, 10); return [...s].reverse().find((p) => p.date <= iso)?.value; };
  const anyDemo = all.some((x) => x.s.data?.meta.demo);

  const summary = useMemo(() => {
    const cpi = get('CPI'), un = get('UNRATE'), ff = get('FEDFUNDS'), gdp = get('GDP');
    const out: string[] = [];
    if (isNum(last(cpi))) out.push(`Inflation is ${last(cpi)!.toFixed(1)}% a year${isNum(ago(cpi, 6)) ? `, ${last(cpi)! < ago(cpi, 6)! ? 'down' : 'up'} from ${ago(cpi, 6)!.toFixed(1)}% six months ago` : ''} (the Fed targets 2%).`);
    if (isNum(last(un))) out.push(`Unemployment is ${last(un)!.toFixed(1)}%${isNum(ago(un, 12)) ? `, ${Math.abs(last(un)! - ago(un, 12)!) < 0.2 ? 'roughly unchanged' : last(un)! > ago(un, 12)! ? 'higher' : 'lower'} than a year ago (${ago(un, 12)!.toFixed(1)}%)` : ''}.`);
    if (isNum(last(ff)) && isNum(last(cpi))) { const real = last(ff)! - last(cpi)!; out.push(`The Fed funds rate (${last(ff)!.toFixed(2)}%) minus inflation gives a real policy rate of ${real.toFixed(1)}% — ${real > 1 ? 'restrictive: money is expensive, slowing the economy' : real < 0 ? 'stimulative: money is cheap in real terms' : 'roughly neutral'}.`); }
    if (gdp && gdp.length > 2) { const g = (gdp[gdp.length - 1].value / gdp[gdp.length - 2].value) ** 4 - 1; out.push(`Real GDP grew at a ${(g * 100).toFixed(1)}% annualised pace last quarter${g < 0 ? ' — a contraction' : ''}.`); }
    return out;
  }, [all.map((x) => x.s.data?.meta.asOf).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const cut = range === 'MAX' ? '0000' : new Date(Date.now() - (range === '5Y' ? 5 : 10) * 365.25 * 864e5).toISOString().slice(0, 10);
  const chart = cur.s.data?.data.filter((p) => p.date >= cut).map((p) => ({ d: p.date, v: p.value }));

  return (
    <div className="p-2 space-y-2">
      {anyDemo && <div className="text-[11px] text-fuchsia-200 border border-fuchsia-700/50 bg-fuchsia-950/30 rounded p-1.5"><Badge tone="demo">DEMO</Badge> Some series are synthetic. Real data needs a free Alpha Vantage key (CPI, unemployment, Fed funds, GDP, payrolls, retail, oil) or a FRED key + CORS proxy (all, incl. M2).</div>}
      <Summary lines={summary} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {all.map(({ d, s }) => {
          const v = last(s.data?.data), p = ago(s.data?.data, 12);
          return (
            <button key={d.id} onClick={() => setSel(d.id)} className={`text-left border rounded p-1.5 hover:border-accent/60 ${sel === d.id ? 'border-accent bg-accent/5' : 'border-line'}`}>
              <div className="text-[10px] text-muted truncate flex items-center gap-1">{d.name}{s.data?.meta.demo && <Badge tone="demo">demo</Badge>}</div>
              <div className="flex items-end justify-between gap-1">
                <div>
                  <div className="num text-[14px] text-zinc-100">{s.loading ? '…' : fmtV(d, v)}</div>
                  <div className={`num text-[10px] ${signClass(isNum(v) && isNum(p) ? v - p : undefined)}`}>{isNum(v) && isNum(p) ? `1y: ${fmtV(d, p)}` : s.error ? 'unavailable' : ''}</div>
                </div>
                {s.data && <Sparkline data={s.data.data.slice(-36).map((x) => x.value)} width={70} height={24} />}
              </div>
            </button>
          );
        })}
      </div>
      {cur.s.error && !cur.s.data ? <DataState error={cur.s.error} onRetry={cur.s.reload} what={cur.d.name} /> : !chart ? <Skeleton rows={6} /> : (
        <ChartBox title={`${cur.d.name} · ${cur.d.freq}`} info={GLOSS[cur.d.id]} height={220} name={`eco-${cur.d.id}`} right={<span className="flex items-center gap-2"><Tabs value={range} onChange={setRange} options={[{ value: '5Y', label: '5Y' }, { value: '10Y', label: '10Y' }, { value: 'MAX', label: 'Max' }]} />{cur.s.data && <SourceBadge meta={cur.s.data.meta} compact />}</span>}>
          <ResponsiveContainer>
            <LineChart data={chart}>
              <CartesianGrid stroke={RC.grid} />
              <XAxis dataKey="d" {...RC.axis} minTickGap={50} />
              <YAxis {...RC.axis} width={50} domain={['auto', 'auto']} tickFormatter={(v) => (cur.d.unit === '%' || cur.d.transform ? `${v}%` : fmtCompact(v, 0))} />
              <Tooltip {...RC.tooltip} formatter={(v: number) => fmtV(cur.d, v)} />
              {cur.d.id === 'CPI' && <ReferenceLine y={2} stroke="#34d399" strokeDasharray="4 3" label={{ value: 'Fed 2% target', fill: '#34d399', fontSize: 10, position: 'insideTopLeft' }} />}
              <Line dataKey="v" stroke={RC.colors[0]} dot={false} strokeWidth={1.8} name={cur.d.name} />
            </LineChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
      <div className="border-l-2 border-accent/60 pl-2 text-[12px] text-zinc-300"><span className="text-[10px] uppercase tracking-wider text-accent mr-1">Why it matters</span>{cur.d.why}</div>
      <LearnNote title="Reading macro data">Markets react to <b>surprises</b> versus expectations, not to the level itself. Watch the direction of travel: is inflation falling toward 2%? Is unemployment starting to rise? Those trends drive what the Fed does next, and the Fed drives interest rates for everything else.</LearnNote>
    </div>
  );
}

export type { Sourced };
