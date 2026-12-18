# Terminal

A free, browser-only financial terminal inspired by professional trading screens and built for **learning**. Every number on screen has a **?** next to it that tells you what it is, how to read it and gives an example. Every panel has an **Explain** button and a plain-English summary.

> For informational/educational purposes only. Not investment advice. Data may be delayed.

---

## What you can do

The site opens on a **friendly Home page**: look up any company, see what your stocks are worth today, a plain-English *report card* for each stock, and big buttons for the common jobs ("Is a stock worth its price?", "How risky is my portfolio?"…). The **Pro view** button at the top switches to the full multi-window workspace described below.

Press **Ctrl+K** (or **/**) and type a command, or just ask a question such as *"is apple expensive?"*.

| Area | Commands |
|---|---|
| Stocks | `AAPL US EQUITY GP` (chart with SMA/EMA/RSI/MACD/Bollinger/VWAP/volume), `DES` (company snapshot), `FA` (5–20 years of financial statements), `RV` (peer comparison), `EE` (earnings), `HDS` (insider trades), `NEWS` |
| Valuation | `DCF` (discounted cash flow with WACC and a sensitivity table), `MULT` (valuation from peer multiples), `DDM` (dividend discount model) |
| Screening | `EQS` (stock screener with explained presets and CSV export) |
| Options | `OMON` (option chain), `OV` (Black-Scholes and binomial pricing, Greeks, implied-volatility solver), `OSA` (multi-leg strategies and payoff charts), `IVS` (volatility smile and surface) |
| Bonds and rates | `YCRV` (yield curve with history), `BOND` (bond calculator), `SPRD` (2s10s and credit spreads), `US10Y` |
| Crypto | `BTC CRYPTO`, `CRYPTO` (market overview), `DEPTH` (live order book), `FUND` (funding rates), `CHAIN` (Bitcoin on-chain data) |
| Macro and FX | `ECO` (inflation, jobs, GDP, Fed funds, M2…), `ECAL` (economic and earnings calendar), `FXC` (currency matrix) |
| Your money | `PORT` (portfolio P&L, risk, VaR, efficient frontier, stress tests), `BT` (strategy backtester), `W` (watchlist) |
| Tools | `FXCV` (currency converter), `TVM` (loan and savings calculators), `NOTE` (notes), `GLOS` (glossary), `HELP`, `SET` (settings and API keys) |

## Use it offline (on a plane)

The app works with **no internet**:

1. While you are online, open the site and press **✈ Save for offline** (top bar, or the card on Home). It stores the whole app plus about 4 MB of **real market data** on your device.
2. Optional but handy: put it on your home screen. On iPhone, use **Safari → Share → Add to Home Screen**, then open it once *from the icon* and press Save there. On a computer, use the **Install** button in Chrome or Edge.
3. On the plane, open it as usual. A strip says *"You're offline"*, and every number carries a badge with its date.

**What is saved:**
- End-of-day prices (5 years) and SEC financials for about 130 big US stocks and ETFs.
- 25 coins.
- Treasury yield curves, currency rates and the main economic series (inflation, jobs, Fed funds, GDP, oil).
- Recent headlines.
- Everything you looked at while online.

With keys, *Save for offline* also refreshes your holdings and watchlist through them. All calculators, the glossary and the lessons work offline as normal. Live-only screens (order book, funding rates, Bitcoin network) need a connection.

The market data is rebuilt every weekday evening by GitHub. It uses free public sources:
- stockanalysis.com and CNBC for prices,
- SEC EDGAR for financials,
- the US Treasury, the ECB, BLS, DBnomics and the New York Fed for rates and the economy,
- Binance for crypto,
- Google News for headlines.

This also means stock screens show **real last-close numbers even without any key**. To add more symbols, list them in `snapshot-extra.txt`.

Panels can be dragged, resized, maximised and saved as layouts. Panels that share a colour dot (amber, cyan, magenta, lime) follow the same ticker. Every table exports to CSV and every chart to PNG.

---

## Data and API keys

Many sources work with **no key at all**: crypto (Binance, CoinGecko), currencies (European Central Bank via Frankfurter), US Treasury yields, Bitcoin network data (mempool.space) and all the calculators.

Without a key, stocks show **real prices from the last market close** (the saved daily data described above, badge *CLOSE*), for about 130 big US companies and ETFs. Free keys add live prices, any ticker, analyst opinions and company news. If nothing at all is available for a screen, it shows clearly labelled DEMO (made-up) data. Nothing fake is ever shown without a DEMO badge.

### Where your keys are stored

- You paste keys into **Keys** (top right) or the `SET` panel.
- They are stored **only in your browser's localStorage**.
- They are sent only to the provider they belong to.
- They are never part of this code, never uploaded anywhere else, and are hidden in error messages.

To remove them, click **Clear** next to each key, or clear your browser's site data.

### Free keys, in order of usefulness

| Provider | What it unlocks | Get a free key |
|---|---|---|
| **Finnhub** (start here) | Real-time quotes, company profile, ratios, peers, news, earnings, analyst ratings, insider trades. 60 calls/min. | https://finnhub.io/register |
| **Twelve Data** | Price history for charts and backtests. 800 calls/day. | https://twelvedata.com/register (the key is on your dashboard) |
| **Financial Modeling Prep** | Financial statements and company descriptions. 250 calls/day. | https://site.financialmodelingprep.com/register |
| **Alpha Vantage** | Long statement history and macro series (CPI, GDP, unemployment, Fed funds). 25 calls/day. | https://www.alphavantage.co/support/#api-key |
| **Polygon.io** | Backup price history and news. 5 calls/min. | https://polygon.io/dashboard/signup |
| **FRED** (optional) | M2, credit spreads and full rate history. FRED also needs a CORS proxy (see below). | https://fred.stlouisfed.org/docs/api/api_key.html (needs a free FRED account) |
| **CoinGecko** (optional) | Higher crypto rate limits. Crypto already works without it. | https://www.coingecko.com/en/api/pricing ("Demo" plan) |
| **Tradier** (optional) | Delayed US option chains. Otherwise use **Import CSV** in `OMON`, or the built-in MODEL chain. | https://developer.tradier.com/user/sign_up |

After pasting a key, press **Test** to check it works. The panel also shows how many calls you have used today. The app caches responses in your browser (IndexedDB) and slows itself down before hitting rate limits.

### Optional: a CORS proxy (for FRED)

Some sources (FRED, sometimes Tradier and Treasury) don't allow requests from websites. You can run a tiny free proxy on Cloudflare Workers:

1. Sign up at https://dash.cloudflare.com, then go to **Workers & Pages → Create → Worker**.
2. Replace the code with the snippet below and deploy it.
3. Copy the worker URL into Settings → CORS proxy as `https://YOUR-WORKER.workers.dev/?url={url}`.

```js
export default {
  async fetch(req) {
    const target = new URL(req.url).searchParams.get('url');
    if (!target) return new Response('missing url', { status: 400 });
    // Only forward to the data sources this app uses.
    const allowed = ['api.stlouisfed.org', 'home.treasury.gov', 'api.tradier.com', 'sandbox.tradier.com'];
    if (!allowed.includes(new URL(target).hostname)) return new Response('host not allowed', { status: 403 });
    const r = await fetch(target, { headers: { Accept: req.headers.get('Accept') ?? '*/*', Authorization: req.headers.get('Authorization') ?? '' } });
    const h = new Headers(r.headers);
    h.set('Access-Control-Allow-Origin', '*');
    h.set('Access-Control-Allow-Headers', '*');
    return new Response(r.body, { status: r.status, headers: h });
  },
};
```

---

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

Other commands:

```bash
npm test
```

```bash
npm run build
```

```bash
npm run check:secrets
```

- `npm test` runs the finance maths against textbook values.
- `npm run build` creates the website in `dist/`.
- `npm run check:secrets` makes sure no API key was committed by accident.

---

## Put it online (GitHub Pages)

1. Push this folder to a GitHub repository, on the `main` branch.
2. On GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Each push to `main` runs `.github/workflows/deploy.yml`, which:
   - checks for secrets;
   - runs the tests;
   - builds with the right base path (`/<repo-name>/`);
   - publishes the site.
4. Your site appears at `https://<your-user>.github.io/<repo-name>/`.

You can also run the workflow by hand from the **Actions** tab ("Run workflow").

---

## How it's organised (for the curious)

```
src/lib/quant/      Pure finance maths: Black-Scholes, bonds, DCF, VaR, backtests… (unit-tested)
src/lib/data/       One adapter per data provider + cache, rate limiting and fallbacks
src/lib/learn/      Glossary (~235 terms), function list and the command-bar parser
src/modules/        One file per screen (GP, DCF, OMON, PORT…)
src/components/     Panels, tables, charts, tooltips, command bar
```

### How data is fetched

- Every data source sits behind an adapter.
- If one provider fails, rate-limits you or needs a missing key, the next one is tried.
- If all fail, you see a clear message explaining why ("no key", "rate-limited", "blocked by browser", "paid plan required"…).
- If none can answer (no key, no internet), the app uses the newer of two copies: the last answer saved on your device (badge **SAVED**) or the daily end-of-day data (badge **CLOSE**).
- DEMO data is used only after that, only when you allow it (Settings → DEMO fallback), and is always labelled.

See `CHANGELOG.md` for what was built in each phase and the workarounds for sources that don't work from a browser.

## Known limits

- **Equities:** free stock data is end-of-day or 15-minute delayed on some providers; Finnhub quotes are real-time for US stocks.
- **Binance:**
  - Binance blocks some countries. The app automatically uses Binance's public data mirror.
  - Futures funding rates (`FUND`) may still be unavailable where you are.
- **Yield curve:** Treasury's free curve file blocks browsers, so `YCRV`, `SPRD` and `US10Y` use the daily saved copy. Add an Alpha Vantage key (or a FRED key plus a proxy) for same-day updates.
- **Offline data:** the saved data is end of day and covers about 130 large US stocks and ETFs. Other tickers work offline only if you opened them, or saved them with your keys, while online. GitHub pauses scheduled runs in repositories with no commits for 60 days. If the saved data stops updating, run the workflow by hand (Actions → Deploy → Run workflow).
- **Calendar:** free providers have no economic calendar that works from a browser, so `ECAL` shows *estimated* release dates, clearly labelled.
- **Options:** no free option-chain API works from a browser without a key. Use Tradier, import a CSV, or explore the labelled MODEL chain.
