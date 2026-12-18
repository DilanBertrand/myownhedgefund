/**
 * The single place that talks to the network.
 * - checks the cache first (fresh → return immediately)
 * - waits for rate-limit budget
 * - retries 429/5xx with exponential backoff (1s, 2s, 4s + jitter)
 * - classifies failures (no key / rate limited / premium / CORS …)
 * - if the network fails but an older cached copy exists, returns it marked "stale"
 */
import { cacheGet, cacheSet } from './cache';
import { acquire } from './rateLimit';
import { DataError } from './errors';
import { useSettings } from '../../store/settings';

export interface FetchOpts {
  provider: string;
  /** cache lifetime in ms (0 = don't cache) */
  ttl: number;
  /** cache key; defaults to the URL with any key stripped */
  cacheKey?: string;
  headers?: Record<string, string>;
  /** route through the user's CORS proxy */
  viaProxy?: boolean;
  /** parse body as text instead of JSON */
  text?: boolean;
  /** inspect a 200 response for provider-specific error payloads */
  check?: (body: unknown) => void;
  retries?: number;
}

export interface FetchResult<T> { body: T; cached: boolean; stale: boolean; fetchedAt: number }

const inflight = new Map<string, Promise<FetchResult<unknown>>>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Remove credentials from a URL so it can be used as a cache key / shown in logs. */
export function redact(url: string): string {
  return url.replace(/([?&](?:apikey|apiKey|token|api_key|x_cg_demo_api_key)=)[^&]+/g, '$1***');
}

export function proxied(url: string): string {
  const p = useSettings.getState().corsProxy.trim();
  if (!p) throw new DataError('cors', 'proxy', 'This source blocks browser requests. Set a CORS proxy in Settings to use it.');
  return p.includes('{url}') ? p.replace('{url}', encodeURIComponent(url)) : p + encodeURIComponent(url);
}

export async function fetchData<T = unknown>(url: string, opts: FetchOpts): Promise<FetchResult<T>> {
  const key = opts.cacheKey ?? redact(url);
  const cached = opts.ttl > 0 ? await cacheGet<T>(key) : undefined;
  if (cached && Date.now() - cached.t < opts.ttl) {
    return { body: cached.v, cached: true, stale: false, fetchedAt: cached.t };
  }
  const existing = inflight.get(key);
  if (existing) return existing as Promise<FetchResult<T>>;
  // No connection: don't wait for timeouts, use the saved copy straight away.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (cached) return { body: cached.v, cached: true, stale: true, fetchedAt: cached.t };
    throw new DataError('network', opts.provider, 'You are offline and this has not been saved on this device yet.');
  }

  const run = (async (): Promise<FetchResult<T>> => {
    try {
      const body = await doFetch<T>(url, opts);
      if (opts.ttl > 0) await cacheSet(key, body, opts.provider);
      return { body, cached: false, stale: false, fetchedAt: Date.now() };
    } catch (e) {
      // Serve stale data rather than nothing, but say so.
      if (cached && !(e instanceof DataError && (e.kind === 'not-found' || e.kind === 'no-key'))) {
        return { body: cached.v, cached: true, stale: true, fetchedAt: cached.t };
      }
      throw e;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, run as Promise<FetchResult<unknown>>);
  return run;
}

async function doFetch<T>(url: string, opts: FetchOpts): Promise<T> {
  const retries = opts.retries ?? 3;
  const target = opts.viaProxy ? proxied(url) : url;
  for (let attempt = 0; ; attempt++) {
    await acquire(opts.provider);
    let res: Response;
    try {
      // Time out hung requests (e.g. plane / hotel wifi that has no real internet).
      res = await fetch(target, { headers: opts.headers, signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(20_000) : undefined });
    } catch {
      // fetch() rejects with TypeError on CORS refusal or no connectivity.
      if (attempt < 1) { await sleep(800); continue; }
      throw new DataError(navigator.onLine === false ? 'network' : 'cors', opts.provider,
        navigator.onLine === false ? 'You appear to be offline.' : `Browser could not reach ${opts.provider} (blocked cross-origin request or network error).`);
    }
    if (res.status === 429 || res.status >= 500) {
      if (attempt < retries) {
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt + Math.random() * 400);
        continue;
      }
      throw new DataError(res.status === 429 ? 'rate-limited' : 'network', opts.provider, `${opts.provider}: HTTP ${res.status}`);
    }
    if (res.status === 401) throw new DataError('bad-key', opts.provider, `${opts.provider} rejected the API key (401).`);
    if (res.status === 402 || res.status === 403) {
      const t = await res.text().catch(() => '');
      if (/premium|plan|subscription|upgrade|access to this resource|not available under/i.test(t)) throw new DataError('premium', opts.provider, `${opts.provider}: needs a paid plan for this data.`);
      throw new DataError('bad-key', opts.provider, `${opts.provider}: access denied (${res.status}). ${t.slice(0, 120)}`);
    }
    if (res.status === 404) throw new DataError('not-found', opts.provider, `${opts.provider}: not found.`);
    if (!res.ok) throw new DataError('network', opts.provider, `${opts.provider}: HTTP ${res.status}`);
    let body: T;
    try {
      body = (opts.text ? await res.text() : await res.json()) as T;
    } catch {
      throw new DataError('parse', opts.provider, `${opts.provider}: could not parse the response.`);
    }
    if (opts.check) {
      try {
        opts.check(body);
      } catch (e) {
        if (e instanceof DataError && e.kind === 'rate-limited' && attempt < retries) {
          await sleep(1500 * 2 ** attempt);
          continue;
        }
        throw e;
      }
    }
    return body;
  }
}
