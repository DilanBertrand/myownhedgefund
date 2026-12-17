/**
 * Every terminal function: its code, plain-English description, the guide
 * shown by "Explain this screen", and keywords used to answer plain questions.
 */
export type Category = 'Equities' | 'Valuation' | 'Screening' | 'Options' | 'Fixed income' | 'Crypto' | 'Macro & FX' | 'Portfolio & risk' | 'Tools' | 'System';

export interface FnDef {
  code: string;
  name: string;
  category: Category;
  /** one line, plain English (shown in HELP and autocomplete) */
  desc: string;
  /** does it follow the panel's ticker? */
  usesSecurity: boolean;
  /** asset kinds it makes sense for */
  kinds?: ('equity' | 'crypto' | 'fx' | 'rate')[];
  keywords: string[];
  explain: { purpose: string; howProsUse: string; lookFirst: string[] };
  size?: { w: number; h: number };
}

export const FUNCTIONS: FnDef[] = [
  // ---------------- Equities ----------------
  { code: 'DES', name: 'Description', category: 'Equities', desc: 'Company snapshot: what it does, size, sector, key ratios and a plain-English summary.', usesSecurity: true, kinds: ['equity', 'crypto'],
    keywords: ['company', 'about', 'what does', 'description', 'overview', 'profile', 'business'],
    explain: { purpose: 'A one-page introduction to a company (or coin): what it does, how big it is, and how the market values it.',
      howProsUse: 'Analysts start here to get oriented before digging into financials: sector, size, valuation multiples versus peers, and recent price range.',
      lookFirst: ['Market cap — is this a giant or a small company?', 'P/E and EV/EBITDA — is it priced richly or cheaply?', 'Margins and ROE — is it a profitable business?', 'Where the price sits in its 52-week range.'] } },
  { code: 'GP', name: 'Graph price', category: 'Equities', desc: 'Interactive price chart with SMA/EMA, Bollinger, VWAP, volume, RSI and MACD.', usesSecurity: true, kinds: ['equity', 'crypto', 'fx', 'rate'],
    keywords: ['chart', 'graph', 'price history', 'technical', 'rsi', 'macd', 'moving average', 'trend', 'candles'],
    explain: { purpose: 'Shows how the price moved over time and overlays technical indicators that summarise trend and momentum.',
      howProsUse: 'Traders check the trend (price vs 50/200-day averages), momentum (RSI, MACD) and volume to time entries; long-term investors use it for context, not prediction.',
      lookFirst: ['Is price above or below its 200-day average (long-term trend)?', 'RSI: above 70 stretched, below 30 washed out.', 'Volume spikes on big moves.', 'Bollinger band width: narrow bands often precede big moves.'] }, size: { w: 14, h: 14 } },
  { code: 'FA', name: 'Financial analysis', category: 'Equities', desc: 'Income statement, balance sheet and cash flow with up to 10 years of history, ratios and growth.', usesSecurity: true, kinds: ['equity'],
    keywords: ['financials', 'income statement', 'balance sheet', 'cash flow', 'revenue', 'profit', 'earnings history', 'margins', 'growth', 'debt'],
    explain: { purpose: 'The company\'s reported numbers over time: how much it sells, how much it keeps as profit, what it owns and owes, and how much cash it really generates.',
      howProsUse: 'Analysts look for trends: steady revenue growth, stable or rising margins, cash flow that matches profits, and debt that isn\'t growing faster than earnings.',
      lookFirst: ['Revenue growth trend (top line).', 'Gross and operating margins — stable or expanding?', 'Free cash flow vs net income.', 'Debt vs equity and cash.'] }, size: { w: 14, h: 16 } },
  { code: 'RV', name: 'Relative value (comps)', category: 'Equities', desc: 'Compare valuation, growth and profitability with peer companies — is it cheap or expensive vs. rivals?', usesSecurity: true, kinds: ['equity'],
    keywords: ['expensive', 'cheap', 'overvalued', 'undervalued', 'peers', 'competitors', 'compare', 'comps', 'valuation vs', 'relative'],
    explain: { purpose: 'Puts the company next to similar businesses so a P/E of 25 means something: is that high or low for this industry?',
      howProsUse: 'Bankers and analysts use comps tables to price IPOs, deals and stocks. A discount to peers needs an explanation (slower growth, more risk) before it\'s a bargain.',
      lookFirst: ['Its P/E and EV/EBITDA vs the peer median.', 'Growth vs peers — higher growth can justify a premium.', 'Margins and ROE vs peers — quality differences.'] }, size: { w: 16, h: 13 } },
  { code: 'EE', name: 'Earnings & estimates', category: 'Equities', desc: 'Past earnings vs analyst estimates (beats and misses), and analyst Buy/Hold/Sell ratings.', usesSecurity: true, kinds: ['equity'],
    keywords: ['earnings', 'estimates', 'eps', 'beat', 'miss', 'analysts', 'consensus', 'surprise', 'ratings'],
    explain: { purpose: 'Shows whether the company has been beating or missing Wall Street\'s expectations and what analysts currently recommend.',
      howProsUse: 'Stocks move on surprises versus expectations. A consistent record of beats and rising estimates is a positive signal; repeated misses or downgrades a negative one.',
      lookFirst: ['Last 4–8 quarters: beat or miss, by how much?', 'Is the trend in EPS up or down?', 'Distribution of analyst ratings and how it changed.'] } },
  { code: 'HDS', name: 'Holders & insiders', category: 'Equities', desc: 'Insider buying/selling by executives and directors (institutional holders when available).', usesSecurity: true, kinds: ['equity'],
    keywords: ['insider', 'holders', 'institutional', 'ownership', 'who owns', 'executives selling'],
    explain: { purpose: 'Who owns the stock and what company insiders are doing with their own shares.',
      howProsUse: 'Insider selling is common (taxes, diversification) and usually not alarming. Clusters of insider BUYING, especially after a drop, are taken as a confidence signal.',
      lookFirst: ['Any purchases (code P) rather than sales (S)?', 'Size of trades relative to the person\'s holdings.', 'Several insiders acting at once.'] } },
  { code: 'NEWS', name: 'News', category: 'Equities', desc: 'Latest headlines for the ticker (or the whole market if no ticker is loaded).', usesSecurity: true, kinds: ['equity', 'crypto'],
    keywords: ['news', 'headlines', 'what happened', 'why is it moving', 'stories'],
    explain: { purpose: 'Headlines that may explain why a price is moving.',
      howProsUse: 'Pros skim headlines for catalysts (earnings, guidance, deals, regulation) and check whether the price reaction matches the news.',
      lookFirst: ['Timestamp — is it new?', 'Source quality.', 'Whether the price already reacted (compare with GP).'] } },
  // ---------------- Valuation ----------------
  { code: 'DCF', name: 'Discounted cash flow', category: 'Valuation', desc: 'Build a DCF: edit growth, margins and WACC, see value per share, every step, and a WACC × growth sensitivity table.', usesSecurity: true, kinds: ['equity'],
    keywords: ['dcf', 'intrinsic value', 'fair value', 'worth', 'valuation', 'what is it worth', 'discounted cash flow', 'wacc', 'expensive', 'undervalued'],
    explain: { purpose: 'Estimates what the business is worth from the cash it will generate in the future, discounted for time and risk.',
      howProsUse: 'Analysts treat DCF as a way to make assumptions explicit, then stress-test them. The sensitivity table matters more than the single headline number.',
      lookFirst: ['Value per share vs the current price.', 'How much of the value comes from the terminal value (above ~75% = fragile).', 'The sensitivity table: does the answer survive ±1% WACC?'] }, size: { w: 16, h: 18 } },
  { code: 'MULT', name: 'Multiples valuation', category: 'Valuation', desc: 'Value the company by applying peers\' median P/E, EV/EBITDA and P/S to its own numbers.', usesSecurity: true, kinds: ['equity'],
    keywords: ['multiples', 'comparables', 'implied price', 'peer valuation', 'relative valuation'],
    explain: { purpose: '"What would this stock be worth if the market valued it like its peers?"',
      howProsUse: 'Used alongside DCF as a market-based cross-check. Different multiples give different answers; pros look at the range.',
      lookFirst: ['Implied price from each multiple vs the current price.', 'Spread between methods — a wide range means low confidence.'] } },
  { code: 'DDM', name: 'Dividend discount model', category: 'Valuation', desc: 'Value a dividend payer from its future dividends (Gordon growth and two-stage), with steps.', usesSecurity: true, kinds: ['equity'],
    keywords: ['dividend', 'ddm', 'gordon', 'dividend value', 'income stock'],
    explain: { purpose: 'Values a stock as the present value of all the dividends it will pay.',
      howProsUse: 'Useful for steady dividend payers (utilities, staples, banks). Very sensitive to the gap between required return and growth.',
      lookFirst: ['Implied value vs price.', 'Is the assumed growth sustainable given the payout ratio?'] } },
  // ---------------- Screening ----------------
  { code: 'EQS', name: 'Equity screener', category: 'Screening', desc: 'Filter stocks by size, P/E, EV/EBITDA, ROE, margins, growth, dividend yield and momentum; presets explained.', usesSecurity: false,
    keywords: ['screen', 'screener', 'find stocks', 'filter', 'cheap stocks', 'value stocks', 'growth stocks', 'high dividend', 'ideas', 'search stocks'],
    explain: { purpose: 'Narrows a universe of companies down to the ones that match your criteria.',
      howProsUse: 'Screens generate ideas, not answers. Pros screen, then research each result (FA, RV, DCF) to understand WHY it passes.',
      lookFirst: ['Start from a preset and read its description.', 'Sort by the metric you care most about.', 'Check sector concentration of the results.'] }, size: { w: 18, h: 16 } },
  // ---------------- Options ----------------
  { code: 'OMON', name: 'Option monitor (chain)', category: 'Options', desc: 'Option chain viewer: calls and puts by strike with prices, volume, open interest, IV and Greeks. Import CSV/JSON or use a provider.', usesSecurity: true, kinds: ['equity', 'crypto'],
    keywords: ['options', 'option chain', 'calls', 'puts', 'strikes', 'open interest', 'omon'],
    explain: { purpose: 'Lists all available options for one expiry so you can compare strikes.',
      howProsUse: 'Traders look at where volume and open interest cluster, how implied volatility changes by strike, and bid/ask spreads (liquidity).',
      lookFirst: ['At-the-money strike (closest to the price).', 'IV across strikes (the smile).', 'Open interest concentrations.'] }, size: { w: 16, h: 16 } },
  { code: 'OV', name: 'Option valuation', category: 'Options', desc: 'Price any option with Black-Scholes and a binomial tree, see every Greek, solve implied volatility — with every step shown.', usesSecurity: true, kinds: ['equity', 'crypto'],
    keywords: ['option price', 'black scholes', 'greeks', 'delta', 'gamma', 'implied volatility', 'iv', 'option calculator', 'binomial'],
    explain: { purpose: 'A calculator showing what an option should be worth and how sensitive it is to price, time, volatility and rates.',
      howProsUse: 'Traders compare model value with market prices (via implied volatility) and use the Greeks to understand and hedge risk.',
      lookFirst: ['Price and delta.', 'Theta — how much you lose per day.', 'Implied vol vs your view of future volatility.'] }, size: { w: 14, h: 18 } },
  { code: 'OSA', name: 'Option strategy analyzer', category: 'Options', desc: 'Build multi-leg strategies (spreads, straddles, condors…), see payoff, P&L over time and plain-English cards.', usesSecurity: true, kinds: ['equity', 'crypto'],
    keywords: ['strategy', 'payoff', 'spread', 'straddle', 'strangle', 'iron condor', 'butterfly', 'covered call', 'protective put', 'hedge'],
    explain: { purpose: 'Shows how a combination of options makes or loses money depending on where the price goes and when.',
      howProsUse: 'Before trading, pros check max profit, max loss, breakevens and how the position behaves as time passes or volatility changes.',
      lookFirst: ['Max loss — can you live with it?', 'Breakeven prices vs how far the stock usually moves.', 'Net theta and vega: are you paid or charged for time and volatility?'] }, size: { w: 18, h: 18 } },
  { code: 'IVS', name: 'Volatility smile & surface', category: 'Options', desc: 'Implied volatility by strike (smile/skew) and by expiry (surface) from an imported or live chain.', usesSecurity: true, kinds: ['equity', 'crypto'],
    keywords: ['volatility surface', 'smile', 'skew', 'term structure', 'iv surface'],
    explain: { purpose: 'Shows how expensive options are at different strikes and expiries.',
      howProsUse: 'Volatility traders look for unusual skew or term structure (e.g. event premium before earnings) to find rich or cheap options.',
      lookFirst: ['Skew: are downside puts pricier than calls?', 'Term structure: near-term vs long-term IV.'] }, size: { w: 16, h: 15 } },
  // ---------------- Fixed income ----------------
  { code: 'YCRV', name: 'Yield curve', category: 'Fixed income', desc: 'US Treasury yield curve today vs 1 month / 1 year ago, its shape explained, and history of any tenor.', usesSecurity: false,
    keywords: ['yield curve', 'bonds', 'treasury', 'rates', 'interest rates', 'inverted', 'recession signal', 'show me bonds', 'us10y', '10 year'],
    explain: { purpose: 'Shows the interest rate the US government pays for each borrowing period, from 1 month to 30 years.',
      howProsUse: 'The curve summarises market expectations for growth, inflation and central-bank policy. Its slope (2s10s, 3m10y) is a watched recession indicator.',
      lookFirst: ['Shape: upward (normal), flat or inverted.', 'How it changed vs a month and a year ago (steepening/flattening).', 'The 10-year yield level.'] }, size: { w: 16, h: 16 } },
  { code: 'BOND', name: 'Bond calculator', category: 'Fixed income', desc: 'Price ↔ yield, Macaulay/modified duration, convexity, DV01 and accrued interest, with step-by-step math.', usesSecurity: false,
    keywords: ['bond calculator', 'bond price', 'yield to maturity', 'duration', 'convexity', 'dv01', 'accrued interest', 'ytm'],
    explain: { purpose: 'Calculates a bond\'s price from its yield (or yield from price) and how sensitive it is to interest rate changes.',
      howProsUse: 'Bond traders think in yield and duration: duration tells them how much they\'ll gain or lose for each move in rates; DV01 sizes hedges.',
      lookFirst: ['Price vs par (above 100 = premium).', 'Modified duration = % price move per 1% yield change.', 'The price-yield chart\'s curve (convexity).'] }, size: { w: 14, h: 18 } },
  { code: 'SPRD', name: 'Spreads', category: 'Fixed income', desc: 'Yield-curve spreads (2s10s, 3m10y, 5s30s) over time, credit spreads when available, and what they signal.', usesSecurity: false,
    keywords: ['spread', '2s10s', 'credit spread', 'steepening', 'flattening', 'high yield', 'investment grade'],
    explain: { purpose: 'Tracks the gap between yields — the slope of the curve and the extra yield companies pay over the government.',
      howProsUse: 'Curve spreads signal growth/policy expectations; credit spreads signal fear in corporate lending. Both widen in stress.',
      lookFirst: ['Is 2s10s positive or negative?', 'Direction of change over recent months.'] } },
  // ---------------- Crypto ----------------
  { code: 'CRYPTO', name: 'Crypto market', category: 'Crypto', desc: 'Top coins by market cap with live prices, 7-day sparklines, total market cap and Bitcoin/Ether dominance.', usesSecurity: false,
    keywords: ['crypto', 'bitcoin', 'ethereum', 'coins', 'crypto market', 'dominance', 'altcoins'],
    explain: { purpose: 'A heat map of the crypto market: what\'s moving and how money is spread across coins.',
      howProsUse: 'Traders watch dominance shifts (risk appetite), the breadth of moves (is everything up or just Bitcoin?) and volume.',
      lookFirst: ['Total market cap change today.', 'BTC dominance trend.', 'Coins moving very differently from Bitcoin.'] }, size: { w: 18, h: 16 } },
  { code: 'DEPTH', name: 'Order book & trades', category: 'Crypto', desc: 'Live order book, depth chart and trade tape via Binance WebSocket.', usesSecurity: true, kinds: ['crypto'],
    keywords: ['order book', 'depth', 'bids', 'asks', 'trades', 'tape', 'liquidity', 'walls'],
    explain: { purpose: 'Shows the live queue of buy and sell orders and every trade as it happens.',
      howProsUse: 'Short-term traders read liquidity: where large orders sit, how thin the book is, and whether aggressive buyers or sellers dominate the tape.',
      lookFirst: ['Bid/ask spread.', 'Large resting orders near the price.', 'Buy vs sell pressure on the tape.'] }, size: { w: 16, h: 16 } },
  { code: 'FUND', name: 'Funding rates', category: 'Crypto', desc: 'Perpetual futures funding rates and open interest — how crowded leveraged longs/shorts are.', usesSecurity: false,
    keywords: ['funding', 'funding rate', 'perpetual', 'leverage', 'open interest', 'futures'],
    explain: { purpose: 'Shows what leveraged traders are paying to hold long or short positions.',
      howProsUse: 'Very positive funding = crowded longs (risk of a sharp flush); negative = crowded shorts (risk of a squeeze).',
      lookFirst: ['Sign and size of BTC/ETH funding.', 'Outliers among altcoins.', 'Funding history for spikes.'] } },
  { code: 'CHAIN', name: 'On-chain (Bitcoin)', category: 'Crypto', desc: 'Bitcoin network stats: hashrate, difficulty, fees, mempool and recent blocks.', usesSecurity: false,
    keywords: ['on-chain', 'onchain', 'hashrate', 'mining', 'fees', 'mempool', 'blocks', 'network'],
    explain: { purpose: 'Health and activity of the Bitcoin network itself.',
      howProsUse: 'Rising hashrate shows miner commitment; fee spikes show demand for block space; difficulty changes affect miner economics.',
      lookFirst: ['Hashrate trend.', 'Current fee levels.', 'Next difficulty adjustment.'] } },
  // ---------------- Macro & FX ----------------
  { code: 'ECO', name: 'Economic indicators', category: 'Macro & FX', desc: 'Key US data — inflation, unemployment, GDP, Fed funds, M2, payrolls — with "why it matters" notes.', usesSecurity: false,
    keywords: ['economy', 'macro', 'inflation', 'cpi', 'unemployment', 'gdp', 'fed', 'interest rate', 'm2', 'jobs', 'recession'],
    explain: { purpose: 'The big-picture economic data that drives interest rates and markets.',
      howProsUse: 'Macro investors track trends and surprises in these series to anticipate central-bank moves, which ripple into every asset.',
      lookFirst: ['Inflation trend vs the Fed\'s 2% target.', 'Unemployment direction.', 'Fed funds rate vs inflation (real rate).'] }, size: { w: 18, h: 18 } },
  { code: 'ECAL', name: 'Economic & earnings calendar', category: 'Macro & FX', desc: 'Upcoming economic releases and company earnings dates (where a free source allows).', usesSecurity: false,
    keywords: ['calendar', 'upcoming', 'events', 'earnings dates', 'release dates', 'schedule'],
    explain: { purpose: 'What\'s coming up that could move markets.',
      howProsUse: 'Traders reduce risk or position ahead of big releases (CPI, jobs, FOMC) and earnings.',
      lookFirst: ['High-impact events this week.', 'Earnings for stocks you own.'] } },
  { code: 'FXC', name: 'FX cross rates', category: 'Macro & FX', desc: 'Matrix of exchange rates between major currencies, daily change heatmap and the dollar index (DXY).', usesSecurity: false,
    keywords: ['fx', 'forex', 'currencies', 'exchange rates', 'dollar', 'euro', 'yen', 'dxy', 'cross rates'],
    explain: { purpose: 'How each major currency is priced against every other one.',
      howProsUse: 'Macro traders watch the dollar\'s broad direction (DXY) and which currencies lead or lag.',
      lookFirst: ['DXY direction.', 'Biggest movers in the change heatmap.'] }, size: { w: 16, h: 14 } },
  // ---------------- Portfolio & risk ----------------
  { code: 'PORT', name: 'Portfolio & risk', category: 'Portfolio & risk', desc: 'Your holdings: P&L, allocation, beta, volatility, Sharpe/Sortino, drawdown, correlations, VaR/CVaR, stress tests and efficient frontier.', usesSecurity: false,
    keywords: ['portfolio', 'holdings', 'risk', 'my stocks', 'var', 'sharpe', 'diversification', 'allocation', 'drawdown', 'stress', 'efficient frontier', 'how risky'],
    explain: { purpose: 'Everything about your own portfolio: how it\'s doing, how risky it is, and how it might behave in bad scenarios.',
      howProsUse: 'Portfolio managers watch concentration, correlation, drawdowns and tail risk (VaR/CVaR), and run stress tests before markets force them to.',
      lookFirst: ['The plain-English risk summary.', 'Largest weights and risk contributions.', 'Max drawdown and VaR in dollars.', 'Which stress scenario hurts most.'] }, size: { w: 24, h: 22 } },
  { code: 'BT', name: 'Backtester', category: 'Portfolio & risk', desc: 'Test MA-crossover, RSI, momentum or rebalancing rules on history vs buy-and-hold, with a plain-English verdict.', usesSecurity: true, kinds: ['equity', 'crypto', 'fx'],
    keywords: ['backtest', 'strategy', 'trading rule', 'moving average crossover', 'would it have worked', 'test strategy', 'simulate'],
    explain: { purpose: 'Replays a trading rule on past prices to see how it would have done compared to just holding.',
      howProsUse: 'Quants use backtests to reject ideas quickly, always comparing to a benchmark after costs and checking robustness across periods.',
      lookFirst: ['Strategy vs buy-and-hold total return AND drawdown.', 'Sharpe ratio comparison.', 'Number of trades (costs).'] }, size: { w: 18, h: 18 } },
  // ---------------- Tools ----------------
  { code: 'W', name: 'Watchlist', category: 'Tools', desc: 'Watchlists with live prices, % change heatmap and sparklines.', usesSecurity: false,
    keywords: ['watchlist', 'monitor', 'my list', 'favorites', 'watch'],
    explain: { purpose: 'Keep an eye on the securities you care about in one place.',
      howProsUse: 'Traders keep several lists (positions, ideas, sector leaders) and click a row to load it into linked panels.',
      lookFirst: ['Biggest movers (heatmap colours).', 'Trends in the sparklines.'] }, size: { w: 10, h: 14 } },
  { code: 'FXCV', name: 'Currency converter', category: 'Tools', desc: 'Convert amounts between currencies at the latest ECB reference rates.', usesSecurity: false,
    keywords: ['convert', 'currency converter', 'exchange', 'how much is', 'dollars to euros'],
    explain: { purpose: 'Converts money between currencies.', howProsUse: 'Quick reference; for trading, live dealer quotes are used instead.', lookFirst: ['Rate date (ECB publishes once a day).'] }, size: { w: 8, h: 10 } },
  { code: 'TVM', name: 'Loan & time-value calculator', category: 'Tools', desc: 'Loan payments, amortisation, future/present value, NPV and IRR.', usesSecurity: false,
    keywords: ['loan', 'mortgage', 'payment', 'interest', 'compound', 'savings', 'future value', 'present value', 'npv', 'irr', 'tvm'],
    explain: { purpose: 'Answers everyday money questions: what will my loan cost, how much will savings grow?',
      howProsUse: 'The same math underlies bond pricing and valuation: everything is discounted cash flows.',
      lookFirst: ['Monthly payment and total interest.', 'How extra payments change the payoff date.'] }, size: { w: 12, h: 16 } },
  { code: 'NOTE', name: 'Notes', category: 'Tools', desc: 'Your research notes, saved in this browser.', usesSecurity: false,
    keywords: ['notes', 'journal', 'write', 'memo'], explain: { purpose: 'Write down your thesis and what you learned.', howProsUse: 'Good investors keep a journal: why they bought, what would make them sell.', lookFirst: ['Write your thesis in one sentence.'] }, size: { w: 10, h: 12 } },
  { code: 'GLOS', name: 'Glossary', category: 'Tools', desc: 'Searchable dictionary of every term in the app: what it is, how to read it, and an example.', usesSecurity: false,
    keywords: ['glossary', 'define', 'definition', 'what is', 'meaning', 'explain term', 'dictionary'],
    explain: { purpose: 'Look up any finance term used in the app.', howProsUse: 'Even pros look things up; precision with terms avoids costly misunderstandings.', lookFirst: ['Search a term, then follow "related" links.'] }, size: { w: 12, h: 16 } },
  { code: 'HELP', name: 'Help', category: 'System', desc: 'Every function with a one-line description, keyboard shortcuts and how commands work.', usesSecurity: false,
    keywords: ['help', 'commands', 'how to', 'functions', 'shortcuts', 'menu'],
    explain: { purpose: 'The map of the terminal.', howProsUse: 'Bloomberg users memorise a handful of mnemonics and look the rest up.', lookFirst: ['Try typing a ticker then a function, e.g. AAPL US EQUITY GP.'] }, size: { w: 16, h: 18 } },
  { code: 'SET', name: 'Settings & API keys', category: 'System', desc: 'Add free API keys (stored only in this browser), data source status, learn mode, cache and proxy.', usesSecurity: false,
    keywords: ['settings', 'api key', 'keys', 'configure', 'setup', 'preferences', 'proxy'],
    explain: { purpose: 'Connect data providers and control how the app behaves.', howProsUse: 'Data entitlements define what a terminal can show.', lookFirst: ['Add a Finnhub key (free) first — it unlocks most equity screens.'] }, size: { w: 14, h: 18 } },
];

export const FN_BY_CODE: Record<string, FnDef> = Object.fromEntries(FUNCTIONS.map((f) => [f.code, f]));

/**
 * Suggest functions for a plain-English question by keyword overlap.
 * "is this stock expensive?" → RV, DCF, MULT …
 */
export function suggestFunctions(q: string, limit = 5): { fn: FnDef; score: number }[] {
  const s = ` ${q.toLowerCase().replace(/[?!.,]/g, ' ')} `;
  const words = s.split(/\s+/).filter((w) => w.length > 2);
  return FUNCTIONS.map((fn) => {
    let score = 0;
    for (const k of fn.keywords) {
      if (s.includes(` ${k} `) || s.includes(` ${k}`)) score += k.split(' ').length * 3;
    }
    for (const w of words) {
      if (fn.name.toLowerCase().includes(w)) score += 1;
      if (fn.desc.toLowerCase().includes(w)) score += 0.5;
    }
    return { fn, score };
  }).filter((x) => x.score >= 1.5).sort((a, b) => b.score - a.score).slice(0, limit);
}
