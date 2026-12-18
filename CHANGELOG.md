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

## Phase 3 — options and fixed income
- OMON chain viewer (calls | strike | puts, IV and delta per contract, expected move, IV vs realised vol); click a contract to value it in OV.
- OV: Black-Scholes and CRR binomial (European + American), all five Greeks explained, IV solver, put-call parity check, value/Greek charts, step-by-step math.
- OSA: 12 strategy templates with plain-English cards, editable legs, payoff at expiry, P&L today / N days forward, IV-shift slider, max profit/loss, breakevens, net Greeks.
- IVS: smile, term structure and a strike × expiry IV surface heatmap.
- YCRV (curve vs 1M/1Y ago, history slider, shape + steepening/flattening read), BOND (price↔yield, dates & day counts, accrued, durations, convexity, DV01, shock table, cash flows), SPRD (2s10s, 3m10y, 5s30s; FRED credit spreads).

### Problems & workarounds
- **No free option-chain API works from a browser without a key**: Tradier's developer token is supported (may need the CORS proxy); otherwise you can import a CSV/JSON chain (template button provided) or view a **MODEL** chain priced with Black-Scholes from the spot price, 3-month historical volatility and a typical skew — always badged MODEL/DEMO. All analytics run locally on whichever chain is loaded.
- The DEMO yield curve now has ~2 years of synthetic history so YCRV/SPRD charts still demonstrate how to read them (badged DEMO).

## Phase 4 — portfolio, risk, backtesting, macro, crypto depth, tools
- PORT: editable holdings (CSV import/export), allocation, P&L; Risk tab (volatility, beta, Sharpe/Sortino, max drawdown, historical & parametric VaR/CVaR at 90/95/99%, correlation matrix, risk contributions); efficient frontier (min-variance, max-Sharpe, your portfolio); stress tests; plain-English risk summary.
- BT backtester: buy & hold, moving-average crossover, RSI, momentum and periodic rebalancing; trading costs; equity curve vs benchmark, drawdown, exposure, stats, trade list, verdict with overfitting warning.
- ECO (CPI, unemployment, Fed funds, GDP, M2, payrolls, retail sales, oil — each with "why it matters"), ECAL (economic releases + earnings), FXC (10-currency matrix, computed DXY, pair history).
- DEPTH (live Binance order book, depth chart, trade tape over WebSocket), FUND (perpetual funding rates, open interest, history), CHAIN (Bitcoin fees, mempool, hashrate, difficulty, recent blocks via mempool.space).
- Tools: FXCV currency converter, TVM (loan/amortisation, savings growth, NPV/IRR, APR↔EAR), NOTE research notes with Markdown export.

### Problems & workarounds
- **Finnhub's economic calendar is a paid endpoint** → ECAL shows an ESTIMATED US release schedule computed from each release's usual rules (first-Friday jobs report, mid-month CPI, holidays skipped), clearly badged, and switches to the real calendar automatically if a paid key answers. Earnings dates use Finnhub's free earnings calendar.
- **Binance futures (fapi.binance.com) is geo-blocked in the US/UK and has no public mirror** → FUND shows a clear error with the reason instead of invented numbers.
- When Binance spot is unreachable and DEMO fallback is on, DEPTH shows a synthetic book badged DEMO (no trade tape).
- DEMO macro series now use realistic levels per indicator (e.g. payrolls ~160k thousand, WTI ~$60) instead of one generic scale.

## Phase 5 — polish, tests, docs
- 15 more unit tests (67 total): rebalancing maths, trading costs, momentum warm-up, analytic max-Sharpe portfolio, risk contributions, FX cross matrix, loan prepayment, APR→EAR, IRR, option-chain CSV/JSON import, third-Friday expiries, model skew.
- Fixed: the rebalancing backtest's benchmark is now a true equal-weight buy & hold (was a daily-rebalanced average); loan/savings calculators showed negative payments.
- Phone layout: command bar gets its own row, secondary header buttons hide on small screens, footer disclaimer wraps.
- DEMO crypto prices start from believable levels; crypto quotes fall back to labelled DEMO like stocks do.
- Plain-language README: setup, where to get every free key, CORS-proxy worker snippet, GitHub Pages deployment.

### Problems & workarounds
- No GitHub repository or token was available in the build environment, so commits were made locally and the deployment workflow is ready to run on first push.
- The build environment's network blocks every market-data host, so live API responses could not be tested end-to-end; adapters follow each provider's documented response format, and all screens were checked with DEMO data in a real browser.

## Live-data check (deployed site, no keys)
- Verified in a real browser against the deployed site: Binance mirror (prices, candles), CoinGecko, Frankfurter/ECB (FX, DXY, gold proxy), mempool.space all answer with CORS allowed.
- **Treasury's daily yield-curve CSV does not send CORS headers**, so the browser blocks it. Without a key, `YCRV`/`SPRD`/`US10Y` show a clear "blocked by the browser" error (never fake numbers). They work with an Alpha Vantage key, or a FRED key plus a CORS proxy.
- api.binance.com is geo-blocked from some networks; the app falls back to the data-api.binance.vision mirror automatically.

## Friendly Home view
- New default start page for non-technical users: big search box, guided 3-step key setup with a built-in "Check it works" button, "My stocks" (worth today, gain/loss), watch list, market today, and task tiles in plain language.
- Stock report page: price chart, plain-English report card (size, price vs profit, growth, profit per $1 of sales, debt, dividend income), 52-week range, news, "dig deeper" buttons. Rules of thumb are unit-tested and framed as comparisons, not advice.
- Pro view (the multi-panel workspace) is one click away; opening any pro function from Home switches to it.
- No more pre-filled example holdings: portfolios start empty, with an opt-in "load example portfolio" button. DEMO stock quotes now match the DEMO chart.

## Home dashboard redesign
- Glass-card dashboard with glowing accents: portfolio hero (animated value, growth chart with 1M–5Y range, holdings editor), allocation donut with concentration warning (or biggest movers when empty), market pulse tiles with sparklines (S&P, Nasdaq, Dow, small caps, bonds, BTC, ETH, SOL), watchlist heatmap, market news, colourful tool tiles.
- Stock report: bigger glowing price header, line/candle toggle, 50/200-day trend lines, meters on each report-card item, analyst target vs price.

## Home "cooler" pass
- Animated aurora + glowing market-wave background, neon animated-border search with typewriter prompts, mouse-following spotlight on cards, big gradient greeting.
- Market-mood gauge (fear ↔ greed from today's moves across the market tiles) and a glowing checklist score ring on stock pages (explicitly not a prediction). Animations respect reduced-motion settings.

## Home "sober" pass
The previous neon/aurora/waves look was rejected as too game-like. Home is now flat: dark neutral panels, thin borders, no glow, no animated background, plain mood bar and score ring, muted chart palette.

## Blue/black/grey/white palette
All amber/green/red/rainbow colours replaced app-wide: blue = accent and gains, slate grey = losses (arrows and signs carry direction), white text, dark blue-black surfaces. Home gained a hero banner and blue-tinted cards.

## Offline mode (works on a plane)
- **Installable app (PWA):**
  - A service worker stores every file of the app (all 34 functions, glossary, lessons) on the device, so it opens with no internet.
  - It has a manifest and icons, so it can be added to a home screen or installed in Chrome or Edge.
  - New versions show an "Update" button instead of reloading under you.
- **Daily end-of-day snapshot (no keys needed):** `scripts/snapshot.mjs` runs on GitHub before every deploy and every weekday at 23:17 UTC. It saves real data as small JSON files in the site:
  - 5-year daily prices for about 127 stocks and ETFs (stockanalysis.com, with CNBC as fallback),
  - P/E and yield (CNBC),
  - SEC EDGAR financial statements, from which margins, growth, ROE and debt are computed,
  - 25 coins (Binance mirror),
  - Treasury curves, ECB currency rates,
  - economic series (BLS direct, DBnomics, the New York Fed and the EIA),
  - Google News headlines.
  It never fails a deploy.
- **Data router:**
  - When no provider answers (no key, offline, outage), screens use the newer of the last good answer saved on the device (badge SAVED) and the snapshot (badge CLOSE). DEMO data is now only the last resort.
  - Offline requests return immediately instead of waiting for timeouts, and hung requests time out after 20 s (plane wifi).
- **UI:**
  - ✈ button in the top bar and a card on Home with a "Save for offline" button. It downloads the app files, the snapshot and the user's holdings and watchlist (through their keys), with a progress bar.
  - Steps to install on iPhone and on desktop.
  - An auto-refresh toggle that downloads new market data in the background.
  - A "You're offline" strip.
- **Copy:** stock screens without keys now show real last-close prices, so the "DEMO until you add a key" wording was updated.
- **Probe findings (GitHub runners):**
  - Stooq (browser check), Yahoo (HTTP 429), Nasdaq, Cboe and FRED are blocked from GitHub's servers.
  - DBnomics' BLS copy stopped in January 2025, so recent CPI, unemployment and payrolls come straight from BLS.
  - M2 and retail sales use dynamic lookups and may be missing. They then fall back to a key or to DEMO, labelled.
- **Fix: company figures from SEC filings:**
  - Companies switch data labels over the years (e.g. "Revenues" vs "RevenueFromContract…"). The snapshot used only the first label it found, so some series stopped years ago (Broadcom's quarters ended in 2019, Nvidia had no revenue). It now merges all labels and prefers the recent ones, for both income and balance-sheet items (Broadcom's equity was missing). Equity falls back to assets minus liabilities.
  - Full years are taken only from annual reports (Amazon's quarterly reports also include trailing-12-month numbers, which were being counted as years).
  - Quarterly cash flow is worked out from the year-to-date totals that 10-Qs report. Average share counts are no longer split by subtraction.
  - Trailing-12-month figures are used only when the last four quarters are back-to-back and recent; otherwise the last full year is shown. EV/EBITDA is left blank when depreciation is missing, instead of being overstated.
- **Fix: matching tickers to SEC filers:**
  - SEC lists a company's tickers as one comma-separated text ("ORCL, ORCL-PD"), so exact matching failed for 24 large companies, which only came out right by luck (first search result).
  - Matching is now exact, with a second search by company name, and there is no first-result fallback (a wrong company is worse than none). All 101 stocks resolve.
  - Exxon's XOM ticker moved to a new holding company in 2026 ("ExxonMobil Holdings Corp") that has no annual report yet; its history is merged with the old Exxon Mobil Corp filer.
  - Booking's recent net income is filed under "net income available to common shareholders", which is now read as a fallback.
