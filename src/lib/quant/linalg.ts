/** Tiny matrix helpers (enough for portfolio math on a handful of assets). */
export type Matrix = number[][];

export const matVec = (m: Matrix, v: number[]) => m.map((row) => row.reduce((s, x, j) => s + x * v[j], 0));
export const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
/** Portfolio variance w'Σw */
export const quadForm = (m: Matrix, w: number[]) => dot(w, matVec(m, w));

/** Inverse via Gauss-Jordan elimination with partial pivoting. */
export function invert(m: Matrix): Matrix {
  const n = m.length;
  const a = m.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-14) throw new Error('Matrix is singular');
    [a[c], a[p]] = [a[p], a[c]];
    const div = a[c][c];
    for (let j = 0; j < 2 * n; j++) a[c][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c];
      for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row) => row.slice(n));
}

/** Euclidean projection of v onto the probability simplex {w ≥ 0, Σw = 1}. */
export function projectSimplex(v: number[]): number[] {
  const u = [...v].sort((a, b) => b - a);
  let css = 0, rho = 0, theta = 0;
  for (let i = 0; i < u.length; i++) {
    css += u[i];
    const t = (css - 1) / (i + 1);
    if (u[i] - t > 0) { rho = i; theta = t; }
  }
  void rho;
  return v.map((x) => Math.max(x - theta, 0));
}
