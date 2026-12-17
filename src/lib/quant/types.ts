/** A single line of a "show your work" explanation displayed next to results. */
export interface CalcStep {
  /** Short name, e.g. "d1" */
  label: string;
  /** The formula written out, e.g. "d1 = [ln(S/K) + (r − q + σ²/2)·T] / (σ·√T)" */
  formula?: string;
  /** The formula with the actual numbers plugged in */
  substituted?: string;
  /** The resulting value */
  value: number | string;
  /** Plain-English meaning of this step */
  explain?: string;
}
