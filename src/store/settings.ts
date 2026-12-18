/**
 * User settings, persisted to localStorage ONLY (never sent anywhere except to
 * the provider each key belongs to). Nothing here is ever committed to git.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ProviderId =
  | 'finnhub' | 'fmp' | 'alphavantage' | 'polygon' | 'twelvedata' | 'coingecko' | 'fred' | 'tradier';

export interface SettingsState {
  keys: Partial<Record<ProviderId, string>>;
  learnMode: boolean;
  /** show clearly-labelled DEMO data when no provider can answer */
  demoFallback: boolean;
  /** optional user-run CORS proxy prefix, e.g. https://my-proxy.workers.dev/?url= */
  corsProxy: string;
  /** use the proxy for providers that block browsers (FRED, Treasury CSV) */
  proxyFor: { fred: boolean; treasury: boolean; tradier: boolean };
  /** order in which equity providers are tried */
  equityOrder: ProviderId[];
  riskFreeRate: number;
  compact: boolean;
  onboarded: boolean;
  /** 'home' = the friendly start page, 'pro' = the multi-panel workspace */
  view: 'home' | 'pro';
  /** keep the daily market snapshot downloaded in the background so the app works offline */
  autoOffline: boolean;
  setKey: (p: ProviderId, v: string) => void;
  set: (patch: Partial<SettingsState>) => void;
  toggleLearn: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      keys: {},
      learnMode: true,
      demoFallback: true,
      corsProxy: '',
      proxyFor: { fred: true, treasury: false, tradier: false },
      equityOrder: ['finnhub', 'twelvedata', 'fmp', 'alphavantage', 'polygon'],
      riskFreeRate: 0.04,
      compact: false,
      onboarded: false,
      view: 'home',
      autoOffline: true,
      setKey: (p, v) => set((s) => ({ keys: { ...s.keys, [p]: v.trim() } })),
      set: (patch) => set(patch),
      toggleLearn: () => set((s) => ({ learnMode: !s.learnMode })),
    }),
    { name: 'terminal-settings', version: 1 },
  ),
);

export const getKey = (p: ProviderId) => useSettings.getState().keys[p] || '';
export const hasKey = (p: ProviderId) => !!getKey(p);
