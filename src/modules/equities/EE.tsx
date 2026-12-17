/**
 * EE — earnings history vs analyst estimates (beats/misses) and the trend in
 * analyst Buy/Hold/Sell ratings.
 */
import { ResponsiveContainer, ComposedChart, BarChart, Bar, Scatter, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useData } from '../../lib/data/useData';
import { getEarnings, getRecommendations } from '../../lib/data/market';
import { Async, SourceBadge } from '../../components/data';
import { Summary, LearnNote } from '../../components/learn';
import { ChartBox, RC } from '../../components/ChartBox';
import { DataTable } from '../../components/DataTable';
import { fmtNum, fmtPct, isNum, signClass } from '../../lib/format';
import { useSec, EquityOnly } from '../shared';
import type { EarningsRecord, Recommendation } from '../../lib/data/types';

export default function EE() {
  const sec = useSec();
  const on = sec.kind === 'equity';
  const e = useData(on ? `earn:${sec.symbol}` : null, () => getEarnings(sec.symbol), { maxAgeMs: 6 * 3_600_000 });
  const r = useData(on ? `recs:${sec.symbol}` : null, () => getRecommendations(sec.symbol), { maxAgeMs: 6 * 3_600_000 });
  if (!on) return <EquityOnly sec={sec} fn="EE" />;
  return (
    <div className="p-2 space-y-2">
      {e.data && r.data && <Summary lines={summary(sec.symbol, e.data.data, r.data.data)} />}
      <Async state={e} what="earnings history">
        {(d) => <Earnings rows={d.data} badge={<SourceBadge meta={d.meta} />} symbol={sec.symbol} />}
      </Async>
      <Async state={r} what="analyst recommendations">
        {(d) => <Recs rows={d.data} badge={<SourceBadge meta={d.meta} />} />}
      </Async>
      <LearnNote title="Reading earnings">Companies report earnings per share (EPS) each quarter. Analysts publish estimates beforehand; the stock often moves on the <b>surprise</b> (actual − estimate), not the number itself. A long streak of small beats is normal — companies guide estimates low. A miss after many beats can hit the price hard.</LearnNote>
    </div>
  );
}

function Earnings({ rows, badge, symbol }: { rows: EarningsRecord[]; badge: React.ReactNode; symbol: string }) {
  const data = [...rows].slice(0, 16).reverse().map((x) => ({ p: x.period.slice(0, 7), Actual: x.actual, Estimate: x.estimate, beat: isNum(x.surprise) ? x.surprise >= 0 : undefined }));
  return (
    <>
      <ChartBox title="EPS: actual (bars) vs estimate (dots)" info="earnings-surprise" height={190} right={badge} name={`ee-${symbol}`}>
        <ResponsiveContainer>
          <ComposedChart data={data}>
            <CartesianGrid stroke={RC.grid} vertical={false} />
            <XAxis dataKey="p" {...RC.axis} />
            <YAxis {...RC.axis} width={40} />
            <Tooltip {...RC.tooltip} formatter={(v: number) => fmtNum(v, 2)} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Bar dataKey="Actual" fill={RC.colors[1]} />
            <Scatter dataKey="Estimate" fill={RC.colors[0]} />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartBox>
      <DataTable rows={rows.slice(0, 20)} rowKey={(x) => x.period} csvName={`earnings-${symbol}`} columns={[
        { key: 'p', label: 'Period', align: 'left', value: (x) => x.period },
        { key: 'rd', label: 'Reported', value: (x) => x.reportDate, render: (x) => <span className="num text-muted">{x.reportDate ?? '—'}</span> },
        { key: 'a', label: 'Actual EPS', info: 'eps', value: (x) => x.actual, render: (x) => <span className="num">{fmtNum(x.actual, 2)}</span> },
        { key: 'e', label: 'Estimate', info: 'eps-estimate', value: (x) => x.estimate, render: (x) => <span className="num">{fmtNum(x.estimate, 2)}</span> },
        { key: 's', label: 'Surprise', info: 'earnings-surprise', value: (x) => x.surprise, render: (x) => <span className={`num ${signClass(x.surprise)}`}>{fmtNum(x.surprise, 2)}</span> },
        { key: 'sp', label: 'Surprise %', value: (x) => x.surprisePct, render: (x) => <span className={`num ${signClass(x.surprisePct)}`}>{fmtPct(x.surprisePct, 1, true)}</span> },
      ]} />
    </>
  );
}

function Recs({ rows, badge }: { rows: Recommendation[]; badge: React.ReactNode }) {
  const data = [...rows].reverse().map((x) => ({ p: x.period.slice(0, 7), 'Strong buy': x.strongBuy, Buy: x.buy, Hold: x.hold, Sell: x.sell, 'Strong sell': x.strongSell }));
  return (
    <ChartBox title="Analyst ratings by month" info="analyst-rating" height={180} right={badge} name="ratings">
      <ResponsiveContainer>
        <BarChart data={data}>
          <CartesianGrid stroke={RC.grid} vertical={false} />
          <XAxis dataKey="p" {...RC.axis} />
          <YAxis {...RC.axis} width={30} />
          <Tooltip {...RC.tooltip} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          <Bar dataKey="Strong buy" stackId="a" fill="#059669" />
          <Bar dataKey="Buy" stackId="a" fill="#34d399" />
          <Bar dataKey="Hold" stackId="a" fill="#a1a1aa" />
          <Bar dataKey="Sell" stackId="a" fill="#fb7185" />
          <Bar dataKey="Strong sell" stackId="a" fill="#be123c" />
        </BarChart>
      </ResponsiveContainer>
    </ChartBox>
  );
}

function summary(sym: string, e: EarningsRecord[], r: Recommendation[]): string[] {
  const out: string[] = [];
  const last8 = e.filter((x) => isNum(x.surprise)).slice(0, 8);
  if (last8.length) {
    const beats = last8.filter((x) => x.surprise! >= 0).length;
    out.push(`${sym} beat analyst EPS estimates in ${beats} of the last ${last8.length} quarters${beats === last8.length ? ' — a clean record (common: companies guide low)' : beats <= last8.length / 2 ? ' — an unreliable record' : ''}.`);
    const l = last8[0];
    out.push(`Latest quarter (${l.period}): EPS ${fmtNum(l.actual, 2)} vs ${fmtNum(l.estimate, 2)} expected (${fmtPct(l.surprisePct, 1, true)}).`);
  }
  const now = r[0];
  if (now) {
    const tot = now.strongBuy + now.buy + now.hold + now.sell + now.strongSell;
    if (tot) {
      const bull = (now.strongBuy + now.buy) / tot;
      out.push(`${tot} analysts cover it: ${fmtPct(bull, 0)} say Buy, ${fmtPct(now.hold / tot, 0)} Hold, ${fmtPct((now.sell + now.strongSell) / tot, 0)} Sell. Analysts are rarely negative — treat "Hold" as lukewarm.`);
    }
  }
  return out;
}
