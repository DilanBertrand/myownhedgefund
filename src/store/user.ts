/** Watchlists, portfolio holdings and notes — all stored only in this browser. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Security } from '../lib/data/types';
import type { AssetClass } from '../lib/quant/risk';

export interface Watchlist { id: string; name: string; items: Security[] }

export interface Holding {
  id: string;
  symbol: string;
  kind: Security['kind'];
  assetClass: AssetClass;
  quantity: number;
  /** average cost per unit */
  cost: number;
  /** manual price override (e.g. for bonds or assets without a data feed) */
  manualPrice?: number;
  /** for bonds: modified duration used in stress tests */
  duration?: number;
  note?: string;
}

export interface Note { id: string; title: string; body: string; updated: number; symbol?: string }

interface UserState {
  watchlists: Watchlist[];
  activeWatchlist: string;
  holdings: Holding[];
  notes: Note[];
  addToWatchlist: (listId: string, s: Security) => void;
  removeFromWatchlist: (listId: string, symbol: string) => void;
  createWatchlist: (name: string) => string;
  deleteWatchlist: (id: string) => void;
  setActiveWatchlist: (id: string) => void;
  upsertHolding: (h: Holding) => void;
  removeHolding: (id: string) => void;
  setHoldings: (h: Holding[]) => void;
  upsertNote: (n: Note) => void;
  deleteNote: (id: string) => void;
}

const uid = () => Math.random().toString(36).slice(2, 10);

const EXAMPLE_HOLDINGS: Holding[] = [
  { id: 'h1', symbol: 'SPY', kind: 'equity', assetClass: 'equity', quantity: 20, cost: 450 },
  { id: 'h2', symbol: 'AAPL', kind: 'equity', assetClass: 'equity', quantity: 25, cost: 170 },
  { id: 'h3', symbol: 'TLT', kind: 'equity', assetClass: 'bond', quantity: 40, cost: 95, duration: 16.5 },
  { id: 'h4', symbol: 'BTC', kind: 'crypto', assetClass: 'crypto', quantity: 0.05, cost: 40000 },
  { id: 'h5', symbol: 'ETH', kind: 'crypto', assetClass: 'crypto', quantity: 1, cost: 2500 },
];

export const useUser = create<UserState>()(
  persist(
    (set) => ({
      watchlists: [
        { id: 'core', name: 'Core', items: [
          { symbol: 'AAPL', kind: 'equity', name: 'Apple Inc.' }, { symbol: 'MSFT', kind: 'equity', name: 'Microsoft Corp.' }, { symbol: 'NVDA', kind: 'equity', name: 'NVIDIA Corp.' },
          { symbol: 'AMZN', kind: 'equity', name: 'Amazon.com Inc.' }, { symbol: 'JPM', kind: 'equity', name: 'JPMorgan Chase' }, { symbol: 'SPY', kind: 'equity', name: 'SPDR S&P 500 ETF' },
          { symbol: 'BTC', kind: 'crypto', name: 'Bitcoin' }, { symbol: 'ETH', kind: 'crypto', name: 'Ethereum' }, { symbol: 'SOL', kind: 'crypto', name: 'Solana' },
          { symbol: 'EURUSD', kind: 'fx', name: 'Euro / US Dollar' },
        ] },
        { id: 'crypto', name: 'Crypto', items: ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'AVAX', 'LINK', 'DOT'].map((s) => ({ symbol: s, kind: 'crypto' as const })) },
      ],
      activeWatchlist: 'core',
      holdings: EXAMPLE_HOLDINGS,
      notes: [{ id: 'welcome', title: 'Welcome', body: 'Use notes to record your investment thesis: why you like a stock, what could go wrong, and what would make you change your mind.\n\nNotes are saved only in this browser.', updated: Date.now() }],
      addToWatchlist: (listId, s) => set((st) => ({ watchlists: st.watchlists.map((w) => (w.id === listId && !w.items.some((i) => i.symbol === s.symbol) ? { ...w, items: [...w.items, s] } : w)) })),
      removeFromWatchlist: (listId, symbol) => set((st) => ({ watchlists: st.watchlists.map((w) => (w.id === listId ? { ...w, items: w.items.filter((i) => i.symbol !== symbol) } : w)) })),
      createWatchlist: (name) => { const id = uid(); set((st) => ({ watchlists: [...st.watchlists, { id, name, items: [] }], activeWatchlist: id })); return id; },
      deleteWatchlist: (id) => set((st) => {
        const rest = st.watchlists.filter((w) => w.id !== id);
        return { watchlists: rest.length ? rest : st.watchlists, activeWatchlist: rest[0]?.id ?? st.activeWatchlist };
      }),
      setActiveWatchlist: (id) => set({ activeWatchlist: id }),
      upsertHolding: (h) => set((st) => ({ holdings: st.holdings.some((x) => x.id === h.id) ? st.holdings.map((x) => (x.id === h.id ? h : x)) : [...st.holdings, { ...h, id: h.id || uid() }] })),
      removeHolding: (id) => set((st) => ({ holdings: st.holdings.filter((h) => h.id !== id) })),
      setHoldings: (h) => set({ holdings: h }),
      upsertNote: (n) => set((st) => ({ notes: st.notes.some((x) => x.id === n.id) ? st.notes.map((x) => (x.id === n.id ? n : x)) : [n, ...st.notes] })),
      deleteNote: (id) => set((st) => ({ notes: st.notes.filter((n) => n.id !== id) })),
    }),
    { name: 'terminal-user', version: 1 },
  ),
);

export { uid };

