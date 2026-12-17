/**
 * FX (foreign exchange) helpers.
 * Rates given as "units of currency per 1 USD" (e.g. EUR: 0.92 means $1 = €0.92).
 */

/** Cross rate: how many units of `quote` one unit of `base` buys. */
export function crossRate(perUsd: Record<string, number>, base: string, quote: string): number {
  const b = base === 'USD' ? 1 : perUsd[base];
  const q = quote === 'USD' ? 1 : perUsd[quote];
  return q / b;
}

/** Full matrix: m[i][j] = price of currency i in units of currency j. */
export function crossMatrix(perUsd: Record<string, number>, ccys: string[]): number[][] {
  return ccys.map((b) => ccys.map((q) => crossRate(perUsd, b, q)));
}

/**
 * US Dollar Index (DXY) from its official ICE formula — a weighted geometric
 * average of the dollar against six currencies (EUR has the largest weight, 57.6%).
 * DXY = 50.14348112 × EURUSD^−0.576 × USDJPY^0.136 × GBPUSD^−0.119 × USDCAD^0.091 × USDSEK^0.042 × USDCHF^0.036
 */
export function dxyFromRates(perUsd: Record<string, number>): number {
  const eurusd = 1 / perUsd.EUR, gbpusd = 1 / perUsd.GBP;
  return 50.14348112 * eurusd ** -0.576 * perUsd.JPY ** 0.136 * gbpusd ** -0.119 * perUsd.CAD ** 0.091 * perUsd.SEK ** 0.042 * perUsd.CHF ** 0.036;
}
