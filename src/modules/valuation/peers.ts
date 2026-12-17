/** Load key ratios for a company and its peers (used by RV and MULT). */
import { useData } from '../../lib/data/useData';
import { getMetrics, getPeers } from '../../lib/data/market';
import type { Meta, Metrics } from '../../lib/data/types';

export interface PeerRow extends Metrics { isTarget?: boolean; meta?: Meta; error?: string }

export function usePeerSet(symbol: string | null, extra: string[], removed: string[]) {
  const peers = useData(symbol ? `peers:${symbol}` : null, () => getPeers(symbol!), { maxAgeMs: 86_400_000 });
  const list = symbol && peers.data ? [symbol, ...new Set([...peers.data.data, ...extra])].filter((s, i) => i === 0 || !removed.includes(s)).slice(0, 12) : [];
  const key = list.length ? `peermetrics:${list.join(',')}` : null;
  const rows = useData(key, async () => {
    const out: PeerRow[] = [];
    // Sequential-ish in small batches keeps us inside free rate limits.
    for (let i = 0; i < list.length; i += 4) {
      const batch = await Promise.all(list.slice(i, i + 4).map(async (s) => {
        try { const m = await getMetrics(s); return { ...m.data, symbol: s, meta: m.meta, isTarget: s === symbol } as PeerRow; }
        catch (e) { return { symbol: s, error: e instanceof Error ? e.message : String(e), isTarget: s === symbol } as PeerRow; }
      }));
      out.push(...batch);
    }
    return out;
  }, { maxAgeMs: 3_600_000 });
  return { peers, rows, list };
}
