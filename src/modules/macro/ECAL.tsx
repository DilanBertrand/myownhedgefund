/**
 * ECAL — upcoming US economic releases and company earnings dates.
 * Earnings come from Finnhub (free key). Finnhub's economic calendar is a paid
 * endpoint, so release dates are ESTIMATED from each release's usual schedule
 * unless the paid endpoint answers.
 */
import { useMemo } from 'react';
import { useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { finnhub } from '../../lib/data/market';
import { hasKey } from '../../store/settings';
import { useWorkspace } from '../../store/workspace';
import { SCREEN_UNIVERSE } from '../../lib/data/universe';
import { isoDate } from '../../lib/data/util';
import { Summary, LearnNote } from '../../components/learn';
import { Tabs, Badge, Toggle } from '../../components/ui';
import { DataState, Skeleton } from '../../components/data';
import { DataTable } from '../../components/DataTable';
import { fmtCompact, fmtNum } from '../../lib/format';

interface Ev { date: string; time: string; event: string; why: string; importance: 'high' | 'medium'; est: boolean; actual?: number | null; estimate?: number | null; prev?: number | null }

const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m, day));
const nthWeekday = (y: number, m: number, wd: number, n: number) => { const f = d(y, m, 1); return d(y, m, 1 + ((wd - f.getUTCDay() + 7) % 7) + 7 * (n - 1)); };
const lastWeekday = (y: number, m: number, wd: number) => { const l = d(y, m + 1, 0); return d(y, m, l.getUTCDate() - ((l.getUTCDay() - wd + 7) % 7)); };
const firstBusiness = (y: number, m: number) => { let x = d(y, m, 1); while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x = d(y, m, x.getUTCDate() + 1); return x; };
const wedBetween = (y: number, m: number, from: number) => { let x = d(y, m, from); while (x.getUTCDay() !== 3) x = d(y, m, x.getUTCDate() + 1); return x; };

/** Fixed-date US federal holidays when no data is released (MM-DD). */
const HOLIDAYS = new Set(['01-01', '06-19', '07-04', '11-11', '12-25']);
/** Move a release off a holiday: the jobs report slips a week, others to the next business day. */
function offHoliday(e: Ev): Ev {
  let x = new Date(`${e.date}T00:00:00Z`);
  const bad = (t: Date) => HOLIDAYS.has(isoDate(t).slice(5)) || t.getUTCDay() === 0 || t.getUTCDay() === 6;
  if (!bad(x)) return e;
  if (e.event.startsWith('Jobs')) x = new Date(x.getTime() + 7 * 864e5);
  else while (bad(x)) x = new Date(x.getTime() + 864e5);
  return { ...e, date: isoDate(x) };
}

/** Rule-of-thumb schedule for the big recurring US releases. Dates are approximate. */
function estimatedCalendar(days: number): Ev[] {
  const out: Ev[] = [];
  const now = new Date(); const end = new Date(now.getTime() + days * 864e5);
  for (let k = -1; k <= Math.ceil(days / 28) + 1; k++) {
    const y = now.getUTCFullYear(), m = now.getUTCMonth() + k;
    const Y = d(y, m, 1).getUTCFullYear(), M = d(y, m, 1).getUTCMonth();
    out.push({ date: isoDate(nthWeekday(Y, M, 5, 1)), time: '08:30 ET', event: 'Jobs report (nonfarm payrolls, unemployment)', why: 'The most market-moving monthly release: hiring pace and wage growth.', importance: 'high', est: true });
    const cpi = wedBetween(Y, M, 10);
    out.push({ date: isoDate(cpi), time: '08:30 ET', event: 'CPI inflation', why: 'Headline and core inflation — drives Fed rate expectations.', importance: 'high', est: true });
    out.push({ date: isoDate(d(Y, M, cpi.getUTCDate() + 1)), time: '08:30 ET', event: 'PPI (producer prices)', why: 'Inflation in the pipeline: what businesses pay.', importance: 'medium', est: true });
    out.push({ date: isoDate(wedBetween(Y, M, 14)), time: '08:30 ET', event: 'Retail sales', why: 'Consumer spending health.', importance: 'medium', est: true });
    out.push({ date: isoDate(firstBusiness(Y, M)), time: '10:00 ET', event: 'ISM manufacturing PMI', why: 'Factory activity; above 50 = expansion.', importance: 'medium', est: true });
    out.push({ date: isoDate(lastWeekday(Y, M, 5)), time: '08:30 ET', event: 'PCE inflation & personal spending', why: "The Fed's preferred inflation gauge.", importance: 'high', est: true });
    if ([0, 3, 6, 9].includes(M)) out.push({ date: isoDate(lastWeekday(Y, M, 4)), time: '08:30 ET', event: 'GDP (advance estimate)', why: 'First read on last quarter\'s growth.', importance: 'high', est: true });
  }
  for (let t = new Date(now); t <= end; t = new Date(t.getTime() + 864e5)) if (t.getUTCDay() === 4) out.push({ date: isoDate(t), time: '08:30 ET', event: 'Initial jobless claims', why: 'Weekly, timely signal of layoffs.', importance: 'medium', est: true });
  const today = isoDate(now), last = isoDate(end);
  return out.map(offHoliday).filter((e) => e.date >= today && e.date <= last).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
}

export default function ECAL() {
  const [tab, setTab] = useParam<'eco' | 'earn'>('tab', 'eco');
  const [bigOnly, setBigOnly] = useParam<boolean>('big', true);
  const from = isoDate(new Date()), to = isoDate(new Date(Date.now() + 14 * 864e5));
  const eco = useData(tab === 'eco' && hasKey('finnhub') ? 'ecal:eco' : null, () => finnhub.economicCalendar(), { maxAgeMs: 3_600_000 });
  const earn = useData(tab === 'earn' ? `ecal:earn:${from}` : null, () => finnhub.earningsCalendar(from, to), { maxAgeMs: 3_600_000 });
  const big = useMemo(() => new Set(SCREEN_UNIVERSE.map((u) => u.symbol)), []);
  const est = useMemo(() => estimatedCalendar(35), []);
  const live: Ev[] | undefined = eco.data?.filter((e) => e.country === 'US').map((e) => ({ date: e.time.slice(0, 10), time: e.time.slice(11, 16) + ' UTC', event: e.event, why: '', importance: e.impact === 'high' ? 'high' : 'medium', est: false, actual: e.actual, estimate: e.estimate, prev: e.prev }));
  const events = live?.length ? live : est;

  return (
    <div className="p-2 space-y-2">
      <Tabs value={tab} onChange={setTab} options={[{ value: 'eco', label: 'Economic releases' }, { value: 'earn', label: 'Earnings (next 2 weeks)' }]} />
      {tab === 'eco' && (
        <>
          {!live?.length && <div className="text-[11px] text-amber-200 border border-amber-700/50 bg-amber-950/20 rounded p-1.5"><Badge tone="warn">ESTIMATED</Badge> Dates follow each release's usual schedule (e.g. jobs report = first Friday) and can shift by a few days. Free providers don't offer an economic calendar from the browser; confirm on bls.gov/schedule and federalreserve.gov (FOMC meetings).</div>}
          <Summary lines={[`Next high-impact release: ${events.find((e) => e.importance === 'high')?.event ?? '—'} on ${events.find((e) => e.importance === 'high')?.date ?? '—'}.`, 'Volatility often jumps around CPI, jobs and Fed days — options get pricier beforehand.']} />
          <DataTable csvName="economic-calendar" rows={events} rowKey={(e, i) => `${e.date}${e.event}${i}`} columns={[
            { key: 'date', label: 'Date', align: 'left', value: (e) => e.date, render: (e) => <span className="num">{e.date} <span className="text-muted">{new Date(e.date + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'short' })}</span></span> },
            { key: 't', label: 'Time', align: 'left', value: (e) => e.time, render: (e) => <span className="num text-muted">{e.time}</span> },
            { key: 'e', label: 'Release', align: 'left', value: (e) => e.event, render: (e) => <span className={e.importance === 'high' ? 'text-accent' : 'text-zinc-200'}>{e.event}{e.est && <span className="text-muted text-[10px]"> (est.)</span>}</span> },
            { key: 'w', label: 'Why it matters', align: 'left', value: (e) => e.why, render: (e) => <span className="text-zinc-400 text-[10px]">{e.why}</span> },
            ...(live?.length ? [
              { key: 'a', label: 'Actual', value: (e: Ev) => e.actual ?? undefined, render: (e: Ev) => <span className="num">{fmtNum(e.actual ?? undefined, 2)}</span> },
              { key: 'f', label: 'Forecast', value: (e: Ev) => e.estimate ?? undefined, render: (e: Ev) => <span className="num">{fmtNum(e.estimate ?? undefined, 2)}</span> },
              { key: 'p', label: 'Previous', value: (e: Ev) => e.prev ?? undefined, render: (e: Ev) => <span className="num text-muted">{fmtNum(e.prev ?? undefined, 2)}</span> },
            ] : []),
          ]} />
        </>
      )}
      {tab === 'earn' && (earn.error ? <DataState error={earn.error} onRetry={earn.reload} what="earnings calendar (free Finnhub key)" /> : !earn.data ? <Skeleton rows={8} /> : (
        <DataTable csvName="earnings-calendar" initialSort="date" initialDir="asc" rows={earn.data.filter((e) => !bigOnly || big.has(e.symbol))} rowKey={(e) => `${e.symbol}${e.date}`}
          toolbar={<Toggle checked={bigOnly} onChange={setBigOnly} label="Large caps only (S&P 100)" />}
          columns={[
            { key: 'date', label: 'Date', align: 'left', value: (e) => e.date, render: (e) => <span className="num">{e.date}</span> },
            { key: 'h', label: 'When', align: 'left', value: (e) => e.hour, render: (e) => <span className="text-muted">{e.hour === 'bmo' ? 'Before open' : e.hour === 'amc' ? 'After close' : e.hour || '—'}</span> },
            { key: 's', label: 'Ticker', align: 'left', value: (e) => e.symbol, render: (e) => <button className="num text-accent hover:underline" onClick={() => useWorkspace.getState().openFunction('EE', { symbol: e.symbol, kind: 'equity' })}>{e.symbol}</button> },
            { key: 'q', label: 'Quarter', value: (e) => `${e.year}Q${e.quarter}` },
            { key: 'ee', label: 'EPS est.', info: 'eps-estimate', value: (e) => e.epsEstimate ?? undefined, render: (e) => <span className="num">{fmtNum(e.epsEstimate ?? undefined, 2)}</span> },
            { key: 'ea', label: 'EPS actual', value: (e) => e.epsActual ?? undefined, render: (e) => <span className="num">{fmtNum(e.epsActual ?? undefined, 2)}</span> },
            { key: 're', label: 'Revenue est.', value: (e) => e.revenueEstimate ?? undefined, render: (e) => <span className="num">{fmtCompact(e.revenueEstimate ?? undefined)}</span> },
          ]} />
      ))}
      <LearnNote title="Why a calendar">Scheduled events cause many of the biggest price moves. Professionals check the calendar every morning so they are never surprised by a CPI print or a company's earnings — and avoid opening new positions right before an event unless that is the point.</LearnNote>
    </div>
  );
}
