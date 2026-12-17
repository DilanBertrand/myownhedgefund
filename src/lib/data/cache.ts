/**
 * Two-level response cache: a small in-memory map in front of IndexedDB.
 * Every entry remembers when it was stored so callers can decide if it is fresh.
 */
import { createStore, get, set, del, keys } from 'idb-keyval';

interface Entry<T> { t: number; v: T; source: string }

const mem = new Map<string, Entry<unknown>>();
let store: ReturnType<typeof createStore> | null = null;
function idb() {
  if (typeof indexedDB === 'undefined') return null;
  if (!store) store = createStore('terminal-cache', 'responses');
  return store;
}

export async function cacheGet<T>(key: string): Promise<Entry<T> | undefined> {
  const m = mem.get(key) as Entry<T> | undefined;
  if (m) return m;
  const s = idb();
  if (!s) return undefined;
  try {
    const e = (await get(key, s)) as Entry<T> | undefined;
    if (e) mem.set(key, e);
    return e;
  } catch {
    return undefined;
  }
}

export async function cacheSet<T>(key: string, v: T, source: string): Promise<void> {
  const e = { t: Date.now(), v, source };
  mem.set(key, e);
  if (mem.size > 500) mem.delete(mem.keys().next().value as string);
  const s = idb();
  if (!s) return;
  try { await set(key, e, s); } catch { /* quota or private mode: ignore */ }
}

export async function cacheClear(): Promise<number> {
  mem.clear();
  const s = idb();
  if (!s) return 0;
  const k = await keys(s);
  await Promise.all(k.map((x) => del(x, s)));
  return k.length;
}

export async function cacheCount(): Promise<number> {
  const s = idb();
  if (!s) return mem.size;
  try { return (await keys(s)).length; } catch { return mem.size; }
}
