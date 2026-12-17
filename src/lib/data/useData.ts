/**
 * React hook for async data with shared in-memory results.
 * Several panels asking for the same key share one request and one result.
 */
import { useEffect, useRef, useState, useCallback } from 'react';

interface State<T> { data?: T; error?: unknown; loading: boolean; updatedAt?: number }

const shared = new Map<string, { data?: unknown; error?: unknown; at: number; p?: Promise<unknown> }>();
const listeners = new Map<string, Set<() => void>>();

function notify(key: string) { listeners.get(key)?.forEach((f) => f()); }

async function load<T>(key: string, fn: () => Promise<T>, force = false): Promise<void> {
  const e = shared.get(key);
  if (e?.p && !force) { await e.p.catch(() => {}); return; }
  const p = fn();
  shared.set(key, { ...(e ?? { at: 0 }), p });
  try {
    const data = await p;
    shared.set(key, { data, at: Date.now() });
  } catch (error) {
    shared.set(key, { data: e?.data, error, at: Date.now() });
  }
  notify(key);
}

/**
 * @param key   unique cache key, or null to skip fetching
 * @param fn    async loader
 * @param opts.refreshMs  re-fetch periodically (e.g. quotes every 30s)
 * @param opts.maxAgeMs   reuse a shared result younger than this (default 60s)
 */
export function useData<T>(key: string | null, fn: () => Promise<T>, opts: { refreshMs?: number; maxAgeMs?: number } = {}) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const read = useCallback((): State<T> => {
    if (!key) return { loading: false };
    const e = shared.get(key);
    return { data: e?.data as T | undefined, error: e?.error, loading: !!e?.p && e.data === undefined && !e.error, updatedAt: e?.at };
  }, [key]);
  const [state, setState] = useState<State<T>>(read);

  useEffect(() => {
    if (!key) { setState({ loading: false }); return; }
    const l = () => setState(read());
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(l);
    const e = shared.get(key);
    const maxAge = opts.maxAgeMs ?? 60_000;
    if (!e || (!e.p && Date.now() - e.at > maxAge) || (e.error && !e.p)) {
      setState((s) => ({ ...s, loading: s.data === undefined }));
      load(key, () => fnRef.current());
    } else setState(read());
    let timer: ReturnType<typeof setInterval> | undefined;
    if (opts.refreshMs) timer = setInterval(() => { if (document.visibilityState === 'visible') load(key, () => fnRef.current(), true); }, opts.refreshMs);
    return () => { listeners.get(key)?.delete(l); if (timer) clearInterval(timer); };
  }, [key, opts.refreshMs, opts.maxAgeMs, read]);

  const reload = useCallback(() => { if (key) { setState((s) => ({ ...s, loading: true })); load(key, () => fnRef.current(), true); } }, [key]);
  return { ...state, reload };
}

export function invalidateAll() { shared.clear(); }
