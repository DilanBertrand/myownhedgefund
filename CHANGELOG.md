# Changelog

Notes on what was built, plus every problem hit along the way and how it was worked around.

## Phase 1 — foundation
- Vite + React + TypeScript + Tailwind scaffold; GitHub Actions workflow deploying to GitHub Pages with `BASE_PATH=/<repo>/`.
- Workspace of draggable/resizable panels (react-grid-layout), saved layouts, 4 security-group link colours.
- Command bar (Ctrl+K or `/`) with Bloomberg-style yellow-key parsing, autocomplete and plain-question → function suggestions.
- Settings (SET): API keys in localStorage only, per-key test button, DEMO toggle, CORS proxy, provider order, cache clear.
- Ticker tape, watchlists (live + heatmap + sparklines), GP chart (SMA/EMA/Bollinger/VWAP/volume/RSI/MACD), DES, NEWS, crypto overview.
- Learn mode, "?" tooltips on terms, "Explain this screen", plain-English summaries, 235-term glossary (GLOS), HELP.
- Pure `src/lib/quant` library with Vitest tests against textbook values.

### Problems & workarounds
- **CORS could not be verified live from the build machine** (its network only reaches package registries). All providers sit behind fallback chains; if one fails in your browser the next is tried and the panel says exactly which failed and why.
- **Finnhub candles are now a paid endpoint** → price history comes from Twelve Data first, then FMP / Alpha Vantage / Polygon.
- **FRED does not send CORS headers** → FRED works only through an optional user-run CORS proxy (README has a 10-line Cloudflare Worker). Macro series fall back to Alpha Vantage's economic endpoints, which do allow browsers.
- **Treasury.gov yield-curve CSV may block browsers** → falls back to FRED (via proxy), then Alpha Vantage `TREASURY_YIELD`, then labelled DEMO.
- **Binance.com returns HTTP 451 in the US** → automatic fallback to the official public-data mirror `data-api.binance.vision` / `data-stream.binance.vision`. Futures funding rates have no mirror and are unavailable in blocked regions (shown as such).
- **Gold, oil and VIX have no free keyless CORS feed** → ticker tape uses PAXG (gold-backed token, Binance), USO and VIXY ETFs as clearly-marked proxies (`*`).
- **DXY is not published free** → computed from ECB rates with the official ICE weights.
- **No GitHub token in the build environment** → the repository has to be created by the owner before the first deploy.
- RSI textbook test values are rounded in the book; test tolerance set to ±0.15.

## Phase 2 — fundamentals, valuation, screener
- FA: income statement, balance sheet, cash flow, computed ratios, Finnhub 10-year ratio history, charts, CAGR column, plain-English read.
- DCF: CAPM → WACC → FCFF projection → Gordon terminal value → per-share value; WACC × terminal-growth sensitivity grid; every step shown.
- MULT (peer multiples with football-field chart), DDM (Gordon and two-stage), RV comps with peer medians and percentile, EE (beats/misses, analyst ratings), HDS (insider Form 4 trades).
- EQS screener over ~100 large US stocks with six explained presets, 11 filters, heatmap columns and CSV.

### Problems & workarounds
- **No free screener endpoint returns valuation ratios** (FMP's free screener has size/sector only) → the screener loads ratios per stock from Finnhub, throttled by the rate limiter and cached for a day; first load takes ~2 minutes on a free key.
- **Institutional (13F) holders need paid tiers** on every supported provider → HDS shows insider trades and explains where to read 13F data for free.
