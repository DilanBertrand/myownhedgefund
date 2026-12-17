/**
 * FRED (Federal Reserve Bank of St. Louis) — free key. The FRED API does NOT
 * allow direct browser requests (no CORS headers), so it is only used when the
 * user sets their own CORS proxy in Settings (see README for a 10-line
 * Cloudflare Worker). The key is sent to FRED through that proxy.
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey, useSettings } from '../../../store/settings';
import type { SeriesPoint } from '../types';

export async function series(id: string, start = '1990-01-01'): Promise<SeriesPoint[]> {
  const k = getKey('fred');
  if (!k) throw new DataError('no-key', 'fred', 'FRED key missing.');
  const s = useSettings.getState();
  if (!s.corsProxy || !s.proxyFor.fred) throw new DataError('cors', 'fred', 'FRED blocks browser requests; set a CORS proxy in Settings to use it.');
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${k}&file_type=json&observation_start=${start}`;
  const r = await fetchData<{ observations: { date: string; value: string }[] }>(url, { provider: 'fred', ttl: 12 * 3_600_000, viaProxy: true });
  const out = (r.body.observations ?? []).map((o) => ({ date: o.date, value: Number(o.value) })).filter((o) => Number.isFinite(o.value));
  if (!out.length) throw new DataError('not-found', 'fred', `No data for ${id}`);
  return out;
}
