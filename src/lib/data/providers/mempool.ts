/**
 * mempool.space — free, no key, CORS allowed. Live Bitcoin network ("on-chain") stats.
 */
import { fetchData } from '../http';

const BASE = 'https://mempool.space/api';
const P = 'mempool';
const get = async <T,>(path: string, ttl: number, text = false) => (await fetchData<T>(`${BASE}${path}`, { provider: P, ttl, text })).body;

export const fees = () => get<{ fastestFee: number; halfHourFee: number; hourFee: number; economyFee: number; minimumFee: number }>('/v1/fees/recommended', 30_000);
export const tipHeight = async () => Number(await get<string>('/blocks/tip/height', 30_000, true));
export const hashrate = () => get<{ hashrates: { timestamp: number; avgHashrate: number }[]; difficulty: { time: number; difficulty: number }[]; currentHashrate: number; currentDifficulty: number }>('/v1/mining/hashrate/1y', 3_600_000);
export const difficultyAdj = () => get<{ progressPercent: number; difficultyChange: number; estimatedRetargetDate: number; remainingBlocks: number; remainingTime: number }>('/v1/difficulty-adjustment', 60_000);
export const mempoolStats = () => get<{ count: number; vsize: number; total_fee: number }>('/mempool', 30_000);
export const recentBlocks = () => get<{ id: string; height: number; timestamp: number; tx_count: number; size: number; extras?: { pool?: { name: string }; medianFee?: number; reward?: number } }[]>('/v1/blocks', 60_000);
