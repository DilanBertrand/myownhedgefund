/**
 * OFFLINE MODE (e.g. on a plane).
 *
 * 1. The app itself: a service worker stores every file of the app on the device,
 *    so it opens with no internet. Installing it ("Add to Home Screen") gives it an icon.
 * 2. Market data: the daily snapshot of real end-of-day data (≈130 stocks & ETFs,
 *    25 coins, rates, currencies, economy, headlines) is downloaded into the
 *    device's cache — automatically in the background, or with "Save for offline".
 * 3. Your own stuff: anything you looked at while online is remembered, and
 *    "Save for offline" also fetches your holdings & watchlist through your keys.
 */
import { create } from 'zustand';
import { useSettings, hasKey, type ProviderId } from '../../store/settings';
import { useUser } from '../../store/user';
import type { Security } from '../data/types';
import { SNAP_BASE, SNAP_CACHE, resetSnapshotMemo, type SnapIndex } from '../data/providers/snapshot';

interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

export interface OfflineStatus {
  snapBuiltAt?: number;
  snapAsOf?: string | null;
  snapFiles?: number;
  snapSavedAt?: number;
  snapCounts?: { stocks: number; coins: number };
  personalSavedAt?: number;
  personalCount?: number;
}

interface OfflineState {
  online: boolean;
  swSupported: boolean;
  /** every file of the app is stored on this device */
  appReady: boolean;
  /** a newer version of the app was downloaded; reload to use it */
  needRefresh: boolean;
  installEvt: BeforeInstallPromptEvent | null;
  standalone: boolean;
  saving: null | { step: string; done: number; total: number; background?: boolean };
  status: OfflineStatus;
  error?: string;
  applyUpdate: () => void;
}

const STATUS_KEY = 'terminal-offline-status';
const loadStatus = (): OfflineStatus => { try { return JSON.parse(localStorage.getItem(STATUS_KEY) ?? '{}'); } catch { return {}; } };
const saveStatus = (s: OfflineStatus) => { try { localStorage.setItem(STATUS_KEY, JSON.stringify(s)); } catch { /* ignore */ } };

let updateSW: ((reload?: boolean) => Promise<void>) | undefined;

export const useOffline = create<OfflineState>(() => ({
  online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  appReady: typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller,
  needRefresh: false,
  installEvt: null,
  standalone: typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true),
  saving: null,
  status: typeof localStorage === 'undefined' ? {} : loadStatus(),
  applyUpdate: () => { void updateSW?.(true); },
}));

const patchStatus = (p: Partial<OfflineStatus>) => {
  const status = { ...useOffline.getState().status, ...p };
  saveStatus(status);
  useOffline.setState({ status });
};

/** Call once at start-up. */
export async function initOffline() {
  const set = useOffline.setState;
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set({ installEvt: e as BeforeInstallPromptEvent }); });
  window.addEventListener('appinstalled', () => set({ installEvt: null, standalone: true }));

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    try {
      const { registerSW } = await import('virtual:pwa-register');
      updateSW = registerSW({
        immediate: true,
        onNeedRefresh: () => set({ needRefresh: true }),
        onOfflineReady: () => set({ appReady: true }),
        onRegisteredSW: (_url, r) => { if (r?.active) set({ appReady: true }); },
        onRegisterError: (e) => set({ error: `Could not set up offline mode: ${e?.message ?? e}` }),
      });
      navigator.serviceWorker.ready.then(() => set({ appReady: true })).catch(() => {});
    } catch (e) { set({ error: String(e) }); }
  }

  // Keep the market snapshot fresh in the background (once per new snapshot).
  const st = useSettings.getState();
  const saveData = (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (st.autoOffline && !saveData && typeof caches !== 'undefined') {
    const run = () => { void downloadSnapshot({ background: true, onlyIfNew: true }).catch(() => {}); };
    setTimeout(() => ('requestIdleCallback' in window ? (window as unknown as { requestIdleCallback: (f: () => void) => void }).requestIdleCallback(run) : run()), 4000);
  }
}

export async function promptInstall() {
  const e = useOffline.getState().installEvt;
  if (!e) return false;
  await e.prompt();
  const r = await e.userChoice.catch(() => ({ outcome: 'dismissed' }));
  useOffline.setState({ installEvt: null });
  return r.outcome === 'accepted';
}

async function fetchIndex(): Promise<SnapIndex | null> {
  try {
    const r = await fetch(`${SNAP_BASE}index.json`, { cache: 'no-cache' });
    if (!r.ok) return null;
    const i = (await r.json()) as SnapIndex;
    return i?.v === 1 ? i : null;
  } catch { return null; }
}

/** Download every snapshot file into the device cache. */
export async function downloadSnapshot({ background = false, onlyIfNew = false } = {}): Promise<boolean> {
  if (typeof caches === 'undefined' || useOffline.getState().saving) return false;
  if (!navigator.onLine) return false;
  const idx = await fetchIndex();
  if (!idx) return false;
  const st = useOffline.getState().status;
  if (onlyIfNew && st.snapBuiltAt === idx.builtAt && st.snapSavedAt) return true;
  const cache = await caches.open(SNAP_CACHE);
  const files = idx.files.filter((f) => f !== 'index.json');
  let done = 0, failed = 0;
  const step = 'Market data (stocks, coins, rates, economy, headlines)';
  useOffline.setState({ saving: { step, done: 0, total: files.length, background } });
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < files.length) {
      const f = files[next++];
      try {
        const url = SNAP_BASE + f;
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) await cache.put(url, res); else failed++;
      } catch { failed++; }
      done++;
      if (done % 5 === 0 || done === files.length) useOffline.setState({ saving: { step, done, total: files.length, background } });
    }
  }));
  // Store the index last, so a half-finished download is never mistaken for a complete one.
  await cache.put(`${SNAP_BASE}index.json`, new Response(JSON.stringify(idx), { headers: { 'Content-Type': 'application/json' } }));
  resetSnapshotMemo();
  const coins = idx.crypto.length;
  patchStatus({ snapBuiltAt: idx.builtAt, snapAsOf: idx.asOf, snapFiles: files.length - failed, snapSavedAt: Date.now(), snapCounts: { stocks: Object.keys(idx.prices).length - coins, coins } });
  useOffline.setState({ saving: null });
  return failed === 0;
}

const PULSE: Security[] = ['SPY', 'QQQ', 'DIA', 'IWM', 'TLT', 'VIXY', 'USO', 'GLD'].map((symbol): Security => ({ symbol, kind: 'equity' }))
  .concat(['BTC', 'ETH', 'SOL'].map((symbol): Security => ({ symbol, kind: 'crypto' })));

/** Everything the user cares about, fetched live (through their keys) and remembered on this device. */
export async function savePersonal(): Promise<number> {
  const m = await import('../data/market');
  const u = useUser.getState();
  const seen = new Map<string, Security>();
  for (const s of [...u.holdings.map((h) => ({ symbol: h.symbol, kind: h.kind }) as Security), ...u.watchlists.flatMap((w) => w.items), ...PULSE]) {
    if (!seen.has(s.symbol)) seen.set(s.symbol, s);
  }
  const secs = [...seen.values()];
  const anyKey = (['finnhub', 'twelvedata', 'fmp', 'alphavantage', 'polygon'] as ProviderId[]).some(hasKey);
  type Job = () => Promise<unknown>;
  const jobs: Job[] = [];
  for (const s of secs) {
    if (s.kind === 'equity' && !anyKey) continue; // without a key the shared snapshot already covers it
    jobs.push(() => m.getQuote(s), () => m.getCandles(s, '5Y'));
    if (s.kind === 'equity') {
      jobs.push(() => m.getProfile(s.symbol), () => m.getMetrics(s.symbol), () => m.getDescription(s.symbol), () => m.getNews(s.symbol),
        () => m.getFinancials(s.symbol, 'annual'), () => m.getEarnings(s.symbol), () => m.getRecommendations(s.symbol), () => m.getPeers(s.symbol));
    }
  }
  if (anyKey) jobs.push(() => m.getNews());
  if (hasKey('fred') || hasKey('alphavantage')) for (const d of m.MACRO_SERIES) jobs.push(() => m.getMacro(d));
  jobs.push(() => m.getYieldCurves());
  const step = anyKey ? 'Your stocks & watchlist (using your keys)' : 'Your coins & watchlist';
  let done = 0;
  useOffline.setState({ saving: { step, done, total: jobs.length } });
  // The data layer's rate limiter paces these per provider.
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      await j().catch(() => {});
      done++;
      useOffline.setState({ saving: { step, done, total: jobs.length } });
    }
  }));
  patchStatus({ personalSavedAt: Date.now(), personalCount: secs.length });
  useOffline.setState({ saving: null });
  return secs.length;
}

/** The big button: app files + market snapshot + the user's own stocks. */
export async function saveEverything(): Promise<void> {
  useOffline.setState({ error: undefined });
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
  try {
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      useOffline.setState({ saving: { step: 'App files', done: 0, total: 1 } });
      await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 15000))]);
      useOffline.setState({ appReady: !!(await navigator.serviceWorker.getRegistration())?.active, saving: null });
    }
    await downloadSnapshot();
    await savePersonal();
  } catch (e) {
    useOffline.setState({ saving: null, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Rough size of everything stored offline, for the status card. */
export async function storageUsed(): Promise<number | undefined> {
  try { return (await navigator.storage?.estimate?.())?.usage; } catch { return undefined; }
}
