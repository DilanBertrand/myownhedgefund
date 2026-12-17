/**
 * CoinGecko public API — no key required (optional free "demo" key raises limits).
 * CORS allowed. Market overview, dominance, coin details and price history.
 */
import { fetchData } from '../http';
import { DataError } from '../errors';
import { getKey } from '../../../store/settings';
import type { SearchResult } from '../types';

const BASE = 'https://api.coingecko.com/api/v3';
const P = 'coingecko';

async function get<T>(path: string, ttl: number): Promise<T> {
  const k = getKey('coingecko');
  const url = `${BASE}${path}${k ? `${path.includes('?') ? '&' : '?'}x_cg_demo_api_key=${k}` : ''}`;
  return (await fetchData<T>(url, { provider: P, ttl })).body;
}

export interface CoinMarket {
  id: string; symbol: string; name: string; image: string; current_price: number; market_cap: number; market_cap_rank: number;
  total_volume: number; high_24h: number; low_24h: number; price_change_percentage_24h: number; circulating_supply: number;
  total_supply: number | null; max_supply: number | null; ath: number; ath_change_percentage: number;
  sparkline_in_7d?: { price: number[] }; price_change_percentage_1h_in_currency?: number; price_change_percentage_7d_in_currency?: number;
}

export const markets = (perPage = 100) =>
  get<CoinMarket[]>(`/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=true&price_change_percentage=1h,24h,7d`, 60_000);

export interface GlobalData {
  data: { active_cryptocurrencies: number; total_market_cap: Record<string, number>; total_volume: Record<string, number>;
    market_cap_percentage: Record<string, number>; market_cap_change_percentage_24h_usd: number; updated_at: number };
}
export const global = () => get<GlobalData>('/global', 5 * 60_000);

export async function coin(id: string) {
  return get<{ id: string; symbol: string; name: string; description: { en: string }; links: { homepage: string[] }; categories: string[]; genesis_date: string | null;
    market_data: { current_price: { usd: number }; market_cap: { usd: number }; fully_diluted_valuation: { usd: number }; circulating_supply: number; total_supply: number; max_supply: number | null; ath: { usd: number }; atl: { usd: number } } }>(
    `/coins/${id}?localization=false&tickers=false&community_data=false&developer_data=false`, 3_600_000);
}

export async function marketChart(id: string, days: number | 'max') {
  const r = await get<{ prices: [number, number][]; total_volumes: [number, number][] }>(`/coins/${id}/market_chart?vs_currency=usd&days=${days}`, 30 * 60_000);
  if (!r.prices?.length) throw new DataError('not-found', P, `No chart for ${id}`);
  return r;
}

export async function search(q: string): Promise<(SearchResult & { id: string })[]> {
  const r = await get<{ coins: { id: string; name: string; symbol: string }[] }>(`/search?query=${encodeURIComponent(q)}`, 86_400_000);
  return (r.coins ?? []).slice(0, 8).map((c) => ({ id: c.id, symbol: c.symbol.toUpperCase(), name: c.name, kind: 'crypto' as const }));
}

/** Map common tickers to CoinGecko ids (CoinGecko uses ids, not symbols). */
export const CG_IDS: Record<string, string> = {
  BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin', XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', AVAX: 'avalanche-2',
  DOT: 'polkadot', LINK: 'chainlink', MATIC: 'matic-network', POL: 'polygon-ecosystem-token', LTC: 'litecoin', TRX: 'tron', TON: 'the-open-network',
  SHIB: 'shiba-inu', UNI: 'uniswap', ATOM: 'cosmos', XLM: 'stellar', BCH: 'bitcoin-cash', NEAR: 'near', APT: 'aptos', ARB: 'arbitrum', OP: 'optimism',
  SUI: 'sui', PAXG: 'pax-gold', USDT: 'tether', USDC: 'usd-coin', AAVE: 'aave', FIL: 'filecoin', ETC: 'ethereum-classic', HBAR: 'hedera-hashgraph',
};
