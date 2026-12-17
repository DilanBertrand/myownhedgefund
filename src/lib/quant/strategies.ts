/**
 * MULTI-LEG OPTION STRATEGIES
 * A strategy is a list of legs (options and/or shares). Its payoff at expiry
 * is the sum of each leg's payoff. Before expiry we value each option leg
 * with Black-Scholes to draw the "P&L today / at a future date" curves.
 */
import { bsPrice, bsGreeks, type OptionType } from './options';

export interface Leg {
  kind: 'option' | 'stock';
  type?: OptionType;
  /** +1 per contract bought, −1 per contract sold. Option quantities are per share (multiply by 100 for US contracts). */
  qty: number;
  strike?: number;
  /** days until this leg expires (options only) */
  days?: number;
  /** price paid (+) or received for the leg, per share */
  premium: number;
  /** volatility used to value the leg before expiry */
  iv?: number;
}

/** Value of one leg at expiry when the underlying is at price s. */
export function legPayoffAtExpiry(leg: Leg, s: number): number {
  if (leg.kind === 'stock') return leg.qty * (s - leg.premium);
  const intrinsic = leg.type === 'call' ? Math.max(s - (leg.strike ?? 0), 0) : Math.max((leg.strike ?? 0) - s, 0);
  return leg.qty * (intrinsic - leg.premium);
}

/** Total P&L of the strategy at expiry for an underlying price s. */
export function strategyPayoff(legs: Leg[], s: number): number {
  return legs.reduce((a, l) => a + legPayoffAtExpiry(l, s), 0);
}

/**
 * P&L of the strategy if the underlying is at s after `daysForward` days pass,
 * valuing remaining option time with Black-Scholes.
 */
export function strategyPnlAt(legs: Leg[], s: number, daysForward: number, r: number, q = 0, ivShift = 0): number {
  return legs.reduce((a, l) => {
    if (l.kind === 'stock') return a + l.qty * (s - l.premium);
    const T = Math.max(((l.days ?? 0) - daysForward) / 365, 0);
    const v = bsPrice({ S: s, K: l.strike ?? 0, T, r, q, sigma: Math.max((l.iv ?? 0.3) + ivShift, 0.0001), type: l.type ?? 'call' });
    return a + l.qty * (v - l.premium);
  }, 0);
}

/** Net Greeks of the whole position (sum over legs). */
export function strategyGreeks(legs: Leg[], s: number, r: number, q = 0) {
  return legs.reduce((acc, l) => {
    if (l.kind === 'stock') { acc.delta += l.qty; return acc; }
    const g = bsGreeks({ S: s, K: l.strike ?? 0, T: Math.max((l.days ?? 0) / 365, 0), r, q, sigma: l.iv ?? 0.3, type: l.type ?? 'call' });
    acc.delta += l.qty * g.delta; acc.gamma += l.qty * g.gamma; acc.vega += l.qty * g.vega; acc.theta += l.qty * g.theta; acc.rho += l.qty * g.rho;
    return acc;
  }, { delta: 0, gamma: 0, vega: 0, theta: 0, rho: 0 });
}

/**
 * Scan a price range to find max profit, max loss and breakevens at expiry.
 * Beyond the range we check the slope to detect unlimited profit/loss.
 */
export function analyzeStrategy(legs: Leg[], spot: number) {
  const strikes = legs.filter((l) => l.kind === 'option').map((l) => l.strike ?? spot);
  const lo = Math.max(0, Math.min(spot, ...strikes) * 0.3);
  const hi = Math.max(spot, ...strikes) * 2;
  const N = 2000;
  let maxP = -Infinity, maxL = Infinity;
  const be: number[] = [];
  let prev = strategyPayoff(legs, lo);
  for (let i = 0; i <= N; i++) {
    const s = lo + ((hi - lo) * i) / N;
    const p = strategyPayoff(legs, s);
    maxP = Math.max(maxP, p); maxL = Math.min(maxL, p);
    if (i > 0 && Math.sign(p) !== Math.sign(prev) && p !== 0) {
      // linear interpolation for the crossing point
      const s0 = lo + ((hi - lo) * (i - 1)) / N;
      be.push(s0 + ((0 - prev) * (s - s0)) / (p - prev));
    }
    prev = p;
  }
  // Slope at the far right tells us about unlimited upside/downside.
  const slopeHi = strategyPayoff(legs, hi * 2) - strategyPayoff(legs, hi);
  const pAt0 = strategyPayoff(legs, 0);
  const netPremium = legs.reduce((a, l) => a + l.qty * l.premium, 0);
  return {
    maxProfit: slopeHi > 1e-9 ? Infinity : Math.max(maxP, pAt0),
    maxLoss: slopeHi < -1e-9 ? -Infinity : Math.min(maxL, pAt0),
    breakevens: be,
    /** positive = you paid money to open (debit), negative = you received money (credit) */
    netPremium,
  };
}

export interface StrategyTemplate {
  id: string;
  name: string;
  outlook: string;
  whenToUse: string;
  maxProfit: string;
  maxLoss: string;
  build: (spot: number, width: number) => Omit<Leg, 'premium' | 'iv' | 'days'>[];
}

/** Ready-made strategies with plain-English cards. `width` ≈ strike spacing. */
export const STRATEGY_TEMPLATES: StrategyTemplate[] = [
  { id: 'long_call', name: 'Long call', outlook: 'Bullish', whenToUse: 'You expect a big rise and want limited risk.',
    maxProfit: 'Unlimited — grows as the price rises above the strike plus premium.', maxLoss: 'The premium paid.',
    build: (s) => [{ kind: 'option', type: 'call', qty: 1, strike: Math.round(s) }] },
  { id: 'long_put', name: 'Long put', outlook: 'Bearish', whenToUse: 'You expect a fall, or want insurance on shares you own.',
    maxProfit: 'Strike minus premium (if the price goes to zero).', maxLoss: 'The premium paid.',
    build: (s) => [{ kind: 'option', type: 'put', qty: 1, strike: Math.round(s) }] },
  { id: 'covered_call', name: 'Covered call', outlook: 'Neutral to mildly bullish', whenToUse: 'You own shares and want extra income, accepting a cap on upside.',
    maxProfit: '(Strike − stock cost) + premium received.', maxLoss: 'Stock cost − premium (if the stock goes to zero).',
    build: (s, w) => [{ kind: 'stock', qty: 1 }, { kind: 'option', type: 'call', qty: -1, strike: Math.round(s + w) }] },
  { id: 'protective_put', name: 'Protective put', outlook: 'Bullish but nervous', whenToUse: 'You own shares and want to cap your downside like insurance.',
    maxProfit: 'Unlimited (stock upside) minus the put cost.', maxLoss: '(Stock cost − strike) + premium paid.',
    build: (s, w) => [{ kind: 'stock', qty: 1 }, { kind: 'option', type: 'put', qty: 1, strike: Math.round(s - w) }] },
  { id: 'bull_call_spread', name: 'Bull call spread', outlook: 'Moderately bullish', whenToUse: 'You expect a moderate rise and want a cheaper trade than a plain call.',
    maxProfit: 'Difference between strikes − net premium paid.', maxLoss: 'Net premium paid.',
    build: (s, w) => [{ kind: 'option', type: 'call', qty: 1, strike: Math.round(s) }, { kind: 'option', type: 'call', qty: -1, strike: Math.round(s + w) }] },
  { id: 'bear_put_spread', name: 'Bear put spread', outlook: 'Moderately bearish', whenToUse: 'You expect a moderate fall at lower cost than a plain put.',
    maxProfit: 'Difference between strikes − net premium paid.', maxLoss: 'Net premium paid.',
    build: (s, w) => [{ kind: 'option', type: 'put', qty: 1, strike: Math.round(s) }, { kind: 'option', type: 'put', qty: -1, strike: Math.round(s - w) }] },
  { id: 'long_straddle', name: 'Long straddle', outlook: 'Big move, either direction', whenToUse: 'Before an event (earnings) when you expect a large move but don\'t know which way.',
    maxProfit: 'Unlimited on the upside; large on the downside.', maxLoss: 'Both premiums paid (if the price ends exactly at the strike).',
    build: (s) => [{ kind: 'option', type: 'call', qty: 1, strike: Math.round(s) }, { kind: 'option', type: 'put', qty: 1, strike: Math.round(s) }] },
  { id: 'long_strangle', name: 'Long strangle', outlook: 'Very big move, either direction', whenToUse: 'Like a straddle but cheaper; needs an even bigger move.',
    maxProfit: 'Unlimited on the upside; large on the downside.', maxLoss: 'Both premiums paid.',
    build: (s, w) => [{ kind: 'option', type: 'call', qty: 1, strike: Math.round(s + w) }, { kind: 'option', type: 'put', qty: 1, strike: Math.round(s - w) }] },
  { id: 'short_straddle', name: 'Short straddle', outlook: 'Very calm', whenToUse: 'You expect the price to stay put and volatility to fall. High risk.',
    maxProfit: 'Both premiums received.', maxLoss: 'Unlimited.',
    build: (s) => [{ kind: 'option', type: 'call', qty: -1, strike: Math.round(s) }, { kind: 'option', type: 'put', qty: -1, strike: Math.round(s) }] },
  { id: 'iron_condor', name: 'Iron condor', outlook: 'Range-bound', whenToUse: 'You expect the price to stay between two levels; you collect premium with capped risk.',
    maxProfit: 'Net premium received.', maxLoss: 'Width of one wing − net premium received.',
    build: (s, w) => [
      { kind: 'option', type: 'put', qty: 1, strike: Math.round(s - 2 * w) },
      { kind: 'option', type: 'put', qty: -1, strike: Math.round(s - w) },
      { kind: 'option', type: 'call', qty: -1, strike: Math.round(s + w) },
      { kind: 'option', type: 'call', qty: 1, strike: Math.round(s + 2 * w) }] },
  { id: 'butterfly', name: 'Long call butterfly', outlook: 'Pinned near a price', whenToUse: 'You expect the price to finish very close to the middle strike.',
    maxProfit: 'Wing width − net premium paid (at the middle strike).', maxLoss: 'Net premium paid.',
    build: (s, w) => [
      { kind: 'option', type: 'call', qty: 1, strike: Math.round(s - w) },
      { kind: 'option', type: 'call', qty: -2, strike: Math.round(s) },
      { kind: 'option', type: 'call', qty: 1, strike: Math.round(s + w) }] },
  { id: 'collar', name: 'Collar', outlook: 'Protect gains cheaply', whenToUse: 'You own shares, buy a put for protection and sell a call to pay for it.',
    maxProfit: 'Call strike − stock cost ± net premium.', maxLoss: 'Stock cost − put strike ± net premium.',
    build: (s, w) => [{ kind: 'stock', qty: 1 }, { kind: 'option', type: 'put', qty: 1, strike: Math.round(s - w) }, { kind: 'option', type: 'call', qty: -1, strike: Math.round(s + w) }] },
];
