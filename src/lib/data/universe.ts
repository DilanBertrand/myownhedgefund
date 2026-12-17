/**
 * Static REFERENCE lists (names and sectors only — no prices, no fundamentals).
 * Used for offline autocomplete and as the default universe for the screener.
 */
import type { AssetKind } from './types';

export interface RefSecurity { symbol: string; name: string; kind: AssetKind; sector?: string }

// Large US companies (roughly the S&P 100) with GICS-style sectors.
const EQ: [string, string, string][] = [
  ['AAPL', 'Apple Inc.', 'Technology'], ['MSFT', 'Microsoft Corp.', 'Technology'], ['NVDA', 'NVIDIA Corp.', 'Technology'], ['AVGO', 'Broadcom Inc.', 'Technology'],
  ['ORCL', 'Oracle Corp.', 'Technology'], ['CRM', 'Salesforce Inc.', 'Technology'], ['ADBE', 'Adobe Inc.', 'Technology'], ['AMD', 'Advanced Micro Devices', 'Technology'],
  ['CSCO', 'Cisco Systems', 'Technology'], ['ACN', 'Accenture plc', 'Technology'], ['IBM', 'IBM Corp.', 'Technology'], ['INTC', 'Intel Corp.', 'Technology'],
  ['QCOM', 'Qualcomm Inc.', 'Technology'], ['TXN', 'Texas Instruments', 'Technology'], ['INTU', 'Intuit Inc.', 'Technology'], ['AMAT', 'Applied Materials', 'Technology'],
  ['MU', 'Micron Technology', 'Technology'], ['NOW', 'ServiceNow', 'Technology'], ['PLTR', 'Palantir Technologies', 'Technology'],
  ['GOOGL', 'Alphabet Inc. (Class A)', 'Communication Services'], ['META', 'Meta Platforms', 'Communication Services'], ['NFLX', 'Netflix Inc.', 'Communication Services'],
  ['DIS', 'Walt Disney Co.', 'Communication Services'], ['CMCSA', 'Comcast Corp.', 'Communication Services'], ['T', 'AT&T Inc.', 'Communication Services'], ['VZ', 'Verizon Communications', 'Communication Services'],
  ['TMUS', 'T-Mobile US', 'Communication Services'],
  ['AMZN', 'Amazon.com Inc.', 'Consumer Discretionary'], ['TSLA', 'Tesla Inc.', 'Consumer Discretionary'], ['HD', 'Home Depot', 'Consumer Discretionary'], ['MCD', "McDonald's Corp.", 'Consumer Discretionary'],
  ['NKE', 'Nike Inc.', 'Consumer Discretionary'], ['LOW', "Lowe's Companies", 'Consumer Discretionary'], ['SBUX', 'Starbucks Corp.', 'Consumer Discretionary'], ['BKNG', 'Booking Holdings', 'Consumer Discretionary'],
  ['GM', 'General Motors', 'Consumer Discretionary'], ['F', 'Ford Motor Co.', 'Consumer Discretionary'],
  ['WMT', 'Walmart Inc.', 'Consumer Staples'], ['PG', 'Procter & Gamble', 'Consumer Staples'], ['KO', 'Coca-Cola Co.', 'Consumer Staples'], ['PEP', 'PepsiCo Inc.', 'Consumer Staples'],
  ['COST', 'Costco Wholesale', 'Consumer Staples'], ['PM', 'Philip Morris Intl.', 'Consumer Staples'], ['MO', 'Altria Group', 'Consumer Staples'], ['MDLZ', 'Mondelez Intl.', 'Consumer Staples'],
  ['CL', 'Colgate-Palmolive', 'Consumer Staples'], ['TGT', 'Target Corp.', 'Consumer Staples'],
  ['JPM', 'JPMorgan Chase', 'Financials'], ['BAC', 'Bank of America', 'Financials'], ['WFC', 'Wells Fargo', 'Financials'], ['GS', 'Goldman Sachs', 'Financials'], ['MS', 'Morgan Stanley', 'Financials'],
  ['C', 'Citigroup', 'Financials'], ['BLK', 'BlackRock', 'Financials'], ['SCHW', 'Charles Schwab', 'Financials'], ['AXP', 'American Express', 'Financials'], ['V', 'Visa Inc.', 'Financials'],
  ['MA', 'Mastercard Inc.', 'Financials'], ['PYPL', 'PayPal Holdings', 'Financials'], ['BRK.B', 'Berkshire Hathaway B', 'Financials'], ['USB', 'U.S. Bancorp', 'Financials'], ['MET', 'MetLife', 'Financials'], ['COF', 'Capital One', 'Financials'],
  ['UNH', 'UnitedHealth Group', 'Health Care'], ['JNJ', 'Johnson & Johnson', 'Health Care'], ['LLY', 'Eli Lilly & Co.', 'Health Care'], ['PFE', 'Pfizer Inc.', 'Health Care'],
  ['MRK', 'Merck & Co.', 'Health Care'], ['ABBV', 'AbbVie Inc.', 'Health Care'], ['TMO', 'Thermo Fisher Scientific', 'Health Care'], ['ABT', 'Abbott Laboratories', 'Health Care'],
  ['DHR', 'Danaher Corp.', 'Health Care'], ['BMY', 'Bristol-Myers Squibb', 'Health Care'], ['AMGN', 'Amgen Inc.', 'Health Care'], ['GILD', 'Gilead Sciences', 'Health Care'],
  ['MDT', 'Medtronic plc', 'Health Care'], ['CVS', 'CVS Health', 'Health Care'], ['ISRG', 'Intuitive Surgical', 'Health Care'],
  ['XOM', 'Exxon Mobil', 'Energy'], ['CVX', 'Chevron Corp.', 'Energy'], ['COP', 'ConocoPhillips', 'Energy'], ['SLB', 'Schlumberger', 'Energy'],
  ['CAT', 'Caterpillar Inc.', 'Industrials'], ['BA', 'Boeing Co.', 'Industrials'], ['HON', 'Honeywell Intl.', 'Industrials'], ['UPS', 'United Parcel Service', 'Industrials'],
  ['GE', 'GE Aerospace', 'Industrials'], ['RTX', 'RTX Corp.', 'Industrials'], ['LMT', 'Lockheed Martin', 'Industrials'], ['DE', 'Deere & Co.', 'Industrials'], ['UNP', 'Union Pacific', 'Industrials'],
  ['MMM', '3M Co.', 'Industrials'], ['FDX', 'FedEx Corp.', 'Industrials'], ['GD', 'General Dynamics', 'Industrials'],
  ['NEE', 'NextEra Energy', 'Utilities'], ['DUK', 'Duke Energy', 'Utilities'], ['SO', 'Southern Co.', 'Utilities'],
  ['LIN', 'Linde plc', 'Materials'], ['DOW', 'Dow Inc.', 'Materials'],
  ['AMT', 'American Tower', 'Real Estate'], ['SPG', 'Simon Property Group', 'Real Estate'], ['PLD', 'Prologis', 'Real Estate'], ['O', 'Realty Income', 'Real Estate'],
];

const ETF: [string, string][] = [
  ['SPY', 'SPDR S&P 500 ETF'], ['QQQ', 'Invesco QQQ (Nasdaq-100)'], ['DIA', 'SPDR Dow Jones ETF'], ['IWM', 'iShares Russell 2000'], ['VTI', 'Vanguard Total Stock Market'],
  ['TLT', 'iShares 20+ Year Treasury'], ['IEF', 'iShares 7-10 Year Treasury'], ['SHY', 'iShares 1-3 Year Treasury'], ['AGG', 'iShares Core US Aggregate Bond'],
  ['LQD', 'iShares Investment Grade Corp Bond'], ['HYG', 'iShares High Yield Corp Bond'], ['GLD', 'SPDR Gold Shares'], ['SLV', 'iShares Silver'], ['USO', 'United States Oil Fund'],
  ['EFA', 'iShares MSCI EAFE'], ['EEM', 'iShares MSCI Emerging Markets'], ['VNQ', 'Vanguard Real Estate'], ['XLK', 'Technology Select Sector'], ['XLF', 'Financial Select Sector'],
  ['XLE', 'Energy Select Sector'], ['XLV', 'Health Care Select Sector'], ['VIXY', 'ProShares VIX Short-Term Futures'], ['UUP', 'Invesco DB US Dollar Index'], ['IBIT', 'iShares Bitcoin Trust'],
];

const CRYPTO: [string, string][] = [
  ['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['BNB', 'BNB'], ['XRP', 'XRP'], ['ADA', 'Cardano'], ['DOGE', 'Dogecoin'], ['AVAX', 'Avalanche'],
  ['DOT', 'Polkadot'], ['LINK', 'Chainlink'], ['LTC', 'Litecoin'], ['TRX', 'TRON'], ['TON', 'Toncoin'], ['SHIB', 'Shiba Inu'], ['UNI', 'Uniswap'], ['ATOM', 'Cosmos'],
  ['XLM', 'Stellar'], ['BCH', 'Bitcoin Cash'], ['NEAR', 'NEAR Protocol'], ['APT', 'Aptos'], ['ARB', 'Arbitrum'], ['OP', 'Optimism'], ['SUI', 'Sui'], ['PAXG', 'PAX Gold (gold-backed token)'], ['AAVE', 'Aave'],
];

const FX: [string, string][] = [
  ['EURUSD', 'Euro / US Dollar'], ['GBPUSD', 'British Pound / US Dollar'], ['USDJPY', 'US Dollar / Japanese Yen'], ['USDCHF', 'US Dollar / Swiss Franc'],
  ['AUDUSD', 'Australian Dollar / US Dollar'], ['USDCAD', 'US Dollar / Canadian Dollar'], ['NZDUSD', 'New Zealand Dollar / US Dollar'], ['EURGBP', 'Euro / British Pound'],
  ['EURJPY', 'Euro / Japanese Yen'], ['USDCNY', 'US Dollar / Chinese Yuan'], ['USDMXN', 'US Dollar / Mexican Peso'], ['USDINR', 'US Dollar / Indian Rupee'],
];

const RATES: [string, string][] = [
  ['US3M', 'US Treasury 3-Month Bill'], ['US2Y', 'US Treasury 2-Year Note'], ['US5Y', 'US Treasury 5-Year Note'], ['US10Y', 'US Treasury 10-Year Note'], ['US30Y', 'US Treasury 30-Year Bond'],
];

export const UNIVERSE: RefSecurity[] = [
  ...EQ.map(([symbol, name, sector]) => ({ symbol, name, sector, kind: 'equity' as const })),
  ...ETF.map(([symbol, name]) => ({ symbol, name, sector: 'ETF', kind: 'equity' as const })),
  ...CRYPTO.map(([symbol, name]) => ({ symbol, name, kind: 'crypto' as const })),
  ...FX.map(([symbol, name]) => ({ symbol, name, kind: 'fx' as const })),
  ...RATES.map(([symbol, name]) => ({ symbol, name, kind: 'rate' as const })),
];

export const SCREEN_UNIVERSE = EQ.map(([symbol, name, sector]) => ({ symbol, name, sector }));

export const CRYPTO_SYMBOLS = new Set(CRYPTO.map((c) => c[0]));
export const FX_SYMBOLS = new Set(FX.map((c) => c[0]));
export const RATE_SYMBOLS: Record<string, { tenor: string; t: number; avMaturity: string; fred: string }> = {
  US3M: { tenor: '3M', t: 0.25, avMaturity: '3month', fred: 'DGS3MO' },
  US2Y: { tenor: '2Y', t: 2, avMaturity: '2year', fred: 'DGS2' },
  US5Y: { tenor: '5Y', t: 5, avMaturity: '5year', fred: 'DGS5' },
  US7Y: { tenor: '7Y', t: 7, avMaturity: '7year', fred: 'DGS7' },
  US10Y: { tenor: '10Y', t: 10, avMaturity: '10year', fred: 'DGS10' },
  US30Y: { tenor: '30Y', t: 30, avMaturity: '30year', fred: 'DGS30' },
};

export function lookupRef(symbol: string): RefSecurity | undefined {
  return UNIVERSE.find((u) => u.symbol === symbol.toUpperCase());
}

export function guessKind(symbol: string): AssetKind {
  const s = symbol.toUpperCase();
  if (CRYPTO_SYMBOLS.has(s)) return 'crypto';
  if (FX_SYMBOLS.has(s) || /^[A-Z]{6}$/.test(s) && ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD'].some((c) => s.startsWith(c)) && ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY', 'MXN', 'INR', 'SEK', 'NOK'].some((c) => s.endsWith(c))) return 'fx';
  if (RATE_SYMBOLS[s]) return 'rate';
  return 'equity';
}
