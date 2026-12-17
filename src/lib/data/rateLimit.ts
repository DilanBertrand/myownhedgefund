/**
 * Per-provider request budgeting so we stay within free-tier limits.
 * - perMinute: sliding window; requests wait for a free slot.
 * - perDay: hard cap tracked in localStorage; once hit we stop calling.
 */
import { DataError } from './errors';

export interface Limit { perMinute?: number; perDay?: number }

export const LIMITS: Record<string, Limit> = {
  finnhub: { perMinute: 50 },
  fmp: { perMinute: 30, perDay: 240 },
  alphavantage: { perMinute: 5, perDay: 25 },
  polygon: { perMinute: 5 },
  twelvedata: { perMinute: 8, perDay: 790 },
  coingecko: { perMinute: 12 },
  binance: { perMinute: 600 },
  frankfurter: { perMinute: 60 },
  treasury: { perMinute: 30 },
  fred: { perMinute: 100 },
  mempool: { perMinute: 60 },
  tradier: { perMinute: 60 },
  fiscaldata: { perMinute: 30 },
};

const windows = new Map<string, number[]>();

function dayKey(provider: string) {
  return `rl:${provider}:${new Date().toISOString().slice(0, 10)}`;
}

export function usedToday(provider: string): number {
  try { return Number(localStorage.getItem(dayKey(provider)) ?? 0); } catch { return 0; }
}

function bumpDay(provider: string) {
  try { localStorage.setItem(dayKey(provider), String(usedToday(provider) + 1)); } catch { /* ignore */ }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Wait until the provider has budget for one more request, then record it. */
export async function acquire(provider: string): Promise<void> {
  const lim = LIMITS[provider] ?? {};
  if (lim.perDay && usedToday(provider) >= lim.perDay) {
    throw new DataError('quota', provider, `Daily free quota (${lim.perDay} requests) reached for ${provider}.`);
  }
  if (lim.perMinute) {
    for (let guard = 0; guard < 120; guard++) {
      const now = Date.now();
      const w = (windows.get(provider) ?? []).filter((t) => now - t < 60_000);
      windows.set(provider, w);
      if (w.length < lim.perMinute) break;
      await sleep(Math.min(60_000 - (now - w[0]) + 50, 5_000));
    }
    windows.get(provider)!.push(Date.now());
  }
  if (lim.perDay) bumpDay(provider);
}

export function minuteUsage(provider: string): number {
  const now = Date.now();
  return (windows.get(provider) ?? []).filter((t) => now - t < 60_000).length;
}
