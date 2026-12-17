/**
 * US Treasury data.
 *  1) Daily par yield curve from home.treasury.gov (CSV). If the browser blocks
 *     it (CORS), the router falls back to Alpha Vantage / FRED / proxy.
 *  2) Fiscal Data API (api.fiscaldata.treasury.gov) — no key, CORS allowed —
 *     average interest rates the government pays on its debt.
 */
import { fetchData } from '../http';
import { useSettings } from '../../../store/settings';
import { DataError } from '../errors';
import type { YieldCurve, CurvePoint } from '../types';

const P = 'treasury';

export const TENORS: { col: string; tenor: string; t: number }[] = [
  { col: '1 Mo', tenor: '1M', t: 1 / 12 }, { col: '2 Mo', tenor: '2M', t: 2 / 12 }, { col: '3 Mo', tenor: '3M', t: 0.25 }, { col: '4 Mo', tenor: '4M', t: 4 / 12 },
  { col: '6 Mo', tenor: '6M', t: 0.5 }, { col: '1 Yr', tenor: '1Y', t: 1 }, { col: '2 Yr', tenor: '2Y', t: 2 }, { col: '3 Yr', tenor: '3Y', t: 3 },
  { col: '5 Yr', tenor: '5Y', t: 5 }, { col: '7 Yr', tenor: '7Y', t: 7 }, { col: '10 Yr', tenor: '10Y', t: 10 }, { col: '20 Yr', tenor: '20Y', t: 20 }, { col: '30 Yr', tenor: '30Y', t: 30 },
];

/** Parse Treasury's CSV ("Date","1 Mo",...) into curves, newest first. */
export function parseTreasuryCsv(csv: string): YieldCurve[] {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines[0].split(',').map((h) => h.replace(/"/g, '').trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(',').map((c) => c.replace(/"/g, '').trim());
    const [m, d, y] = cells[0].split('/');
    const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    const points: CurvePoint[] = [];
    for (const tn of TENORS) {
      const i = header.indexOf(tn.col);
      const v = i >= 0 ? Number(cells[i]) : NaN;
      if (i >= 0 && cells[i] !== '' && Number.isFinite(v)) points.push({ tenor: tn.tenor, t: tn.t, y: v });
    }
    return { date, points };
  }).filter((c) => c.points.length > 3);
}

export async function yieldCurves(year: number): Promise<YieldCurve[]> {
  const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&page&_format=csv`;
  const viaProxy = useSettings.getState().proxyFor.treasury && !!useSettings.getState().corsProxy;
  const r = await fetchData<string>(url, { provider: P, ttl: 3 * 3_600_000, text: true, viaProxy, retries: 1 });
  const curves = parseTreasuryCsv(r.body);
  if (!curves.length) throw new DataError('parse', P, 'Treasury CSV had no rows');
  return curves;
}

export async function avgInterestRates() {
  const url = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=200';
  const r = await fetchData<{ data: { record_date: string; security_type_desc: string; security_desc: string; avg_interest_rate_amt: string }[] }>(url, { provider: 'fiscaldata', ttl: 24 * 3_600_000 });
  return r.body.data;
}
