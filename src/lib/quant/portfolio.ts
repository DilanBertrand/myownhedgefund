/**
 * MEAN-VARIANCE OPTIMISATION (Markowitz, 1952)
 *
 * Idea: combining assets that don't move perfectly together lowers risk.
 * For every level of expected return there is a mix with the lowest risk;
 * plotting those mixes gives the "efficient frontier".
 *
 * Caveat for learners: the inputs (expected returns) are estimated from the
 * past and are very noisy, so optimised weights can be extreme and unstable.
 * Treat results as a teaching tool, not a recommendation.
 */
import { quadForm, dot, matVec, projectSimplex, type Matrix } from './linalg';

export interface FrontierPoint { weights: number[]; ret: number; vol: number; sharpe: number }

/**
 * Long-only optimiser: maximise  μ'w − (λ/2)·w'Σw  subject to w ≥ 0, Σw = 1,
 * via projected gradient ascent. Large λ → minimum variance; small λ → maximum return.
 */
export function optimizeLongOnly(mu: number[], cov: Matrix, lambda: number, iters = 3000): number[] {
  const n = mu.length;
  let w = new Array(n).fill(1 / n);
  // step size from the largest diagonal entry keeps the iteration stable
  const L = lambda * Math.max(...cov.map((r) => r.reduce((s, x) => s + Math.abs(x), 0))) + 1e-9;
  const step = 1 / L;
  for (let k = 0; k < iters; k++) {
    const g = matVec(cov, w).map((x, i) => mu[i] - lambda * x);
    w = projectSimplex(w.map((x, i) => x + step * g[i]));
  }
  return w;
}

export function portfolioStats(w: number[], mu: number[], cov: Matrix, rf = 0): { ret: number; vol: number; sharpe: number } {
  const ret = dot(w, mu);
  const vol = Math.sqrt(Math.max(quadForm(cov, w), 0));
  return { ret, vol, sharpe: (ret - rf) / vol };
}

/** Trace the efficient frontier (annualised μ and Σ expected). */
export function efficientFrontier(mu: number[], cov: Matrix, rf = 0, points = 30): {
  frontier: FrontierPoint[]; minVar: FrontierPoint; maxSharpe: FrontierPoint;
} {
  const lambdas = Array.from({ length: points }, (_, i) => 10 ** (3 - (i * 4.5) / (points - 1))); // 1000 → ~0.03
  const frontier = lambdas.map((l) => {
    const w = optimizeLongOnly(mu, cov, l, 1500);
    return { weights: w, ...portfolioStats(w, mu, cov, rf) };
  }).sort((a, b) => a.vol - b.vol);
  const minVar = frontier.reduce((a, b) => (b.vol < a.vol ? b : a));
  // refine max-Sharpe with a direct search around the frontier
  let maxSharpe = frontier.reduce((a, b) => (b.sharpe > a.sharpe ? b : a));
  for (let l = 0.05; l < 200; l *= 1.15) {
    const w = optimizeLongOnly(mu, cov, l, 1500);
    const s = portfolioStats(w, mu, cov, rf);
    if (s.sharpe > maxSharpe.sharpe) maxSharpe = { weights: w, ...s };
  }
  return { frontier, minVar, maxSharpe };
}

/** Random long-only portfolios — the "cloud" of possible mixes behind the frontier. */
export function randomPortfolios(mu: number[], cov: Matrix, n = 1500, rf = 0, seed = 42): FrontierPoint[] {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => {
    const raw = mu.map(() => -Math.log(rand() + 1e-12)); // Dirichlet(1) sample
    const tot = raw.reduce((a, b) => a + b, 0);
    const w = raw.map((x) => x / tot);
    return { weights: w, ...portfolioStats(w, mu, cov, rf) };
  });
}

/** Contribution of each asset to total portfolio risk (sums to 100%). */
export function riskContributions(w: number[], cov: Matrix): number[] {
  const total = quadForm(cov, w);
  const mc = matVec(cov, w);
  return w.map((wi, i) => (wi * mc[i]) / total);
}
