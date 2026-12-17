/**
 * OPTIONS PRICING
 *
 * An option is a contract giving the right (not the obligation) to buy (call)
 * or sell (put) an asset at a fixed "strike" price K before/at expiry T.
 *
 * Inputs used throughout:
 *  S     = current price of the underlying (e.g. the stock)
 *  K     = strike price
 *  T     = time to expiry in YEARS (30 days ≈ 30/365 = 0.082)
 *  r     = risk-free interest rate, continuously compounded (0.05 = 5%)
 *  q     = dividend yield, continuously compounded (0.01 = 1%)
 *  sigma = volatility: annualised standard deviation of returns (0.20 = 20%)
 */
import { normCdf, normPdf } from './normal';
import type { CalcStep } from './types';

export type OptionType = 'call' | 'put';

export interface BSInputs {
  S: number; K: number; T: number; r: number; sigma: number; q?: number; type: OptionType;
}

export interface Greeks {
  price: number;
  /** $ change in option price per $1 move in the underlying */
  delta: number;
  /** change in delta per $1 move in the underlying */
  gamma: number;
  /** $ change in option price per 1 percentage-point rise in volatility */
  vega: number;
  /** $ change in option price per calendar day that passes */
  theta: number;
  /** $ change in option price per 1 percentage-point rise in interest rates */
  rho: number;
}

/** d1 and d2 — the two "standardised distances" at the heart of Black-Scholes. */
export function d1d2({ S, K, T, r, sigma, q = 0 }: BSInputs) {
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  return { d1, d2 };
}

/**
 * Black-Scholes-Merton price for a European option (exercisable only at expiry).
 * Call = S·e^(−qT)·N(d1) − K·e^(−rT)·N(d2)
 * Put  = K·e^(−rT)·N(−d2) − S·e^(−qT)·N(−d1)
 * N(x) is the normal CDF: the probability of a standard bell-curve value below x.
 */
export function bsPrice(inp: BSInputs): number {
  const { S, K, T, r, sigma, q = 0, type } = inp;
  if (T <= 0 || sigma <= 0) {
    // At expiry (or zero vol) the option is worth its intrinsic value.
    const fwdS = S * Math.exp(-q * Math.max(T, 0));
    const pvK = K * Math.exp(-r * Math.max(T, 0));
    return type === 'call' ? Math.max(fwdS - pvK, 0) : Math.max(pvK - fwdS, 0);
  }
  const { d1, d2 } = d1d2(inp);
  const dfq = Math.exp(-q * T), dfr = Math.exp(-r * T);
  return type === 'call'
    ? S * dfq * normCdf(d1) - K * dfr * normCdf(d2)
    : K * dfr * normCdf(-d2) - S * dfq * normCdf(-d1);
}

/** All Black-Scholes Greeks (sensitivities). Units chosen to match trader conventions. */
export function bsGreeks(inp: BSInputs): Greeks {
  const { S, K, T, r, sigma, q = 0, type } = inp;
  const price = bsPrice(inp);
  if (T <= 0 || sigma <= 0) {
    const itm = type === 'call' ? S > K : S < K;
    return { price, delta: itm ? (type === 'call' ? 1 : -1) : 0, gamma: 0, vega: 0, theta: 0, rho: 0 };
  }
  const { d1, d2 } = d1d2(inp);
  const sqrtT = Math.sqrt(T);
  const dfq = Math.exp(-q * T), dfr = Math.exp(-r * T);
  const pdf = normPdf(d1);
  const delta = type === 'call' ? dfq * normCdf(d1) : dfq * (normCdf(d1) - 1);
  const gamma = (dfq * pdf) / (S * sigma * sqrtT);
  const vega = (S * dfq * pdf * sqrtT) / 100; // per 1 vol point (1%)
  const thetaYear = type === 'call'
    ? -(S * dfq * pdf * sigma) / (2 * sqrtT) - r * K * dfr * normCdf(d2) + q * S * dfq * normCdf(d1)
    : -(S * dfq * pdf * sigma) / (2 * sqrtT) + r * K * dfr * normCdf(-d2) - q * S * dfq * normCdf(-d1);
  const theta = thetaYear / 365; // per calendar day
  const rho = (type === 'call' ? K * T * dfr * normCdf(d2) : -K * T * dfr * normCdf(-d2)) / 100;
  return { price, delta, gamma, vega, theta, rho };
}

/** Black-Scholes price plus a step-by-step explanation for the UI. */
export function bsWithSteps(inp: BSInputs): { greeks: Greeks; steps: CalcStep[] } {
  const { S, K, T, r, sigma, q = 0, type } = inp;
  const greeks = bsGreeks(inp);
  const { d1, d2 } = d1d2(inp);
  const f = (x: number, n = 4) => x.toFixed(n);
  const steps: CalcStep[] = [
    { label: 'Moneyness ln(S/K)', formula: 'ln(S / K)', substituted: `ln(${S} / ${K})`, value: f(Math.log(S / K)),
      explain: 'How far the price is above (+) or below (−) the strike, in log terms.' },
    { label: 'Vol over the period σ√T', formula: 'σ × √T', substituted: `${sigma} × √${f(T)}`, value: f(sigma * Math.sqrt(T)),
      explain: 'Expected size of a typical move between now and expiry.' },
    { label: 'd1', formula: '[ln(S/K) + (r − q + σ²/2)·T] / (σ√T)',
      substituted: `[${f(Math.log(S / K))} + (${r} − ${q} + ${f(sigma * sigma / 2)})·${f(T)}] / ${f(sigma * Math.sqrt(T))}`, value: f(d1),
      explain: 'Standardised distance to the strike, adjusted for drift. Bigger = deeper in the money for a call.' },
    { label: 'd2', formula: 'd1 − σ√T', substituted: `${f(d1)} − ${f(sigma * Math.sqrt(T))}`, value: f(d2),
      explain: `N(d2) = ${f(normCdf(d2))} is the (risk-neutral) chance the ${type} finishes in the money${type === 'put' ? ' — for the put use N(−d2) = ' + f(normCdf(-d2)) : ''}.` },
    { label: 'N(d1), N(d2)', formula: 'normal CDF', value: `${f(normCdf(d1))}, ${f(normCdf(d2))}`,
      explain: 'Probabilities from the bell curve. N(d1) is close to the call delta.' },
    type === 'call'
      ? { label: 'Call price', formula: 'S·e^(−qT)·N(d1) − K·e^(−rT)·N(d2)',
          substituted: `${S}·${f(Math.exp(-q * T))}·${f(normCdf(d1))} − ${K}·${f(Math.exp(-r * T))}·${f(normCdf(d2))}`, value: f(greeks.price),
          explain: 'Expected value of the stock you receive minus the discounted strike you pay, each weighted by probability.' }
      : { label: 'Put price', formula: 'K·e^(−rT)·N(−d2) − S·e^(−qT)·N(−d1)',
          substituted: `${K}·${f(Math.exp(-r * T))}·${f(normCdf(-d2))} − ${S}·${f(Math.exp(-q * T))}·${f(normCdf(-d1))}`, value: f(greeks.price),
          explain: 'Discounted strike you receive minus the stock you hand over, each weighted by probability.' },
  ];
  return { greeks, steps };
}

/**
 * Binomial tree (Cox-Ross-Rubinstein). Models the price going up by factor u
 * or down by d each small step, then works backwards from expiry.
 * Unlike Black-Scholes it can price AMERICAN options (exercise any time):
 * at every node we take max(hold value, exercise-now value).
 */
export function binomialPrice(inp: BSInputs & { steps?: number; american?: boolean }): number {
  const { S, K, T, r, sigma, q = 0, type, steps = 200, american = false } = inp;
  if (T <= 0) return Math.max(type === 'call' ? S - K : K - S, 0);
  const dt = T / steps;
  const u = Math.exp(sigma * Math.sqrt(dt));
  const d = 1 / u;
  const disc = Math.exp(-r * dt);
  // Risk-neutral probability of an up move.
  const p = (Math.exp((r - q) * dt) - d) / (u - d);
  const payoff = (s: number) => Math.max(type === 'call' ? s - K : K - s, 0);
  const vals = new Float64Array(steps + 1);
  for (let i = 0; i <= steps; i++) vals[i] = payoff(S * u ** (steps - i) * d ** i);
  for (let n = steps - 1; n >= 0; n--) {
    for (let i = 0; i <= n; i++) {
      const hold = disc * (p * vals[i] + (1 - p) * vals[i + 1]);
      vals[i] = american ? Math.max(hold, payoff(S * u ** (n - i) * d ** i)) : hold;
    }
  }
  return vals[0];
}

/**
 * Implied volatility: the σ that makes the Black-Scholes price equal the
 * market price. It's the market's forecast of future volatility.
 * Newton-Raphson (fast, uses vega) with a bisection fallback (always works).
 * Returns NaN if the price is outside no-arbitrage bounds.
 */
export function impliedVol(marketPrice: number, inp: Omit<BSInputs, 'sigma'>, tol = 1e-7): number {
  const { S, K, T, r, q = 0, type } = inp;
  const lower = type === 'call' ? Math.max(S * Math.exp(-q * T) - K * Math.exp(-r * T), 0) : Math.max(K * Math.exp(-r * T) - S * Math.exp(-q * T), 0);
  const upper = type === 'call' ? S * Math.exp(-q * T) : K * Math.exp(-r * T);
  if (!(marketPrice > lower - 1e-12) || marketPrice >= upper || T <= 0) return NaN;
  let sigma = 0.3;
  for (let i = 0; i < 50; i++) {
    const g = bsGreeks({ ...inp, sigma });
    const diff = g.price - marketPrice;
    if (Math.abs(diff) < tol) return sigma;
    const vegaRaw = g.vega * 100;
    if (vegaRaw < 1e-8) break;
    const next = sigma - diff / vegaRaw;
    if (!(next > 0 && next < 10)) break;
    sigma = next;
  }
  // Bisection fallback
  let lo = 1e-6, hi = 5;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const p = bsPrice({ ...inp, sigma: mid });
    if (Math.abs(p - marketPrice) < tol) return mid;
    if (p > marketPrice) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

/** Put-call parity check: C − P should equal S·e^(−qT) − K·e^(−rT). */
export function putCallParityGap(call: number, put: number, S: number, K: number, T: number, r: number, q = 0) {
  return call - put - (S * Math.exp(-q * T) - K * Math.exp(-r * T));
}
