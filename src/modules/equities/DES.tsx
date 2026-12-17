/**
 * DES — company (or coin) description with key stats and a generated plain-English summary.
 */
import { usePanel } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { getProfile, getMetrics, getQuote, getDescription, cg } from '../../lib/data/market';
import { Async, SourceBadge, Skeleton, DataState } from '../../components/data';
import { Summary, LearnNote } from '../../components/learn';
import { Stat, Section, Btn } from '../../components/ui';
import { fmtMoney, fmtPct, fmtMult, fmtPrice, fmtCompact, signClass, isNum } from '../../lib/format';
import { useWorkspace } from '../../store/workspace';
import type { Metrics, Profile, Quote } from '../../lib/data/types';

export default function DES() {
  const { security } = usePanel();
  const sec = security ?? { symbol: 'AAPL', kind: 'equity' as const };
  if (sec.kind === 'crypto') return <CryptoDES symbol={sec.symbol} />;
  if (sec.kind !== 'equity') {
    return (
      <div className="p-3 space-y-2">
        <Summary lines={[sec.kind === 'fx' ? `${sec.symbol} is an exchange rate: how many ${sec.symbol.slice(3)} one ${sec.symbol.slice(0, 3)} buys.` : `${sec.symbol} is a US Treasury yield — the interest rate the government pays to borrow for that period.`]} />
        <Btn onClick={() => useWorkspace.getState().openFunction(sec.kind === 'fx' ? 'FXC' : 'YCRV', sec)}>Open {sec.kind === 'fx' ? 'FX cross rates (FXC)' : 'yield curve (YCRV)'}</Btn>
      </div>
    );
  }
  return <EquityDES symbol={sec.symbol} />;
}

function EquityDES({ symbol }: { symbol: string }) {
  const prof = useData(`profile:${symbol}`, () => getProfile(symbol), { maxAgeMs: 3_600_000 });
  const met = useData(`metrics:${symbol}`, () => getMetrics(symbol), { maxAgeMs: 3_600_000 });
  const q = useData(`quote:equity:${symbol}`, () => getQuote({ symbol, kind: 'equity' }), { refreshMs: 30_000, maxAgeMs: 20_000 });
  const desc = useData(`desc:${symbol}`, () => getDescription(symbol), { maxAgeMs: 3_600_000 });

  return (
    <div className="p-2 space-y-2">
      <Async state={prof} what={`profile for ${symbol}`}>
        {(p) => (
          <div className="flex items-start gap-2">
            {p.data.logo && <img src={p.data.logo} alt="" className="w-8 h-8 rounded bg-white/90 object-contain" loading="lazy" />}
            <div className="min-w-0 flex-1">
              <div className="text-[14px] text-white font-semibold truncate">{p.data.name} <span className="num text-accent text-[12px]">{symbol}</span></div>
              <div className="text-[11px] text-muted truncate">{[p.data.exchange, p.data.sector, p.data.industry !== p.data.sector ? p.data.industry : '', p.data.country].filter(Boolean).join(' · ')}</div>
            </div>
            <div className="text-right">
              {q.data ? (
                <>
                  <div className="num text-[16px] text-white">{fmtPrice(q.data.data.price)}</div>
                  <div className={`num text-[11px] ${signClass(q.data.data.change)}`}>{fmtPrice(q.data.data.change)} ({fmtPct(q.data.data.changePct, 2, true)})</div>
                </>
              ) : <div className="skeleton w-20 h-5" />}
            </div>
          </div>
        )}
      </Async>
      {prof.data && met.data && <Summary lines={buildSummary(prof.data.data, met.data.data, q.data?.data)} />}
      <Async state={met} what="key ratios" skeleton={<Skeleton rows={4} />}>
        {(m) => <MetricsGrid m={m.data} p={prof.data?.data} q={q.data?.data} />}
      </Async>
      {met.data?.data && <RangeBar m={met.data.data} price={q.data?.data.price} />}
      <Section title="Business description">
        {desc.data ? <p className="text-[12px] leading-relaxed text-zinc-300 whitespace-pre-line">{desc.data.data}</p> : desc.error ? <p className="text-muted text-[11px]">No description available from configured providers (Finnhub's free profile has none; FMP, Polygon or Alpha Vantage do).</p> : <Skeleton rows={4} />}
      </Section>
      <LearnNote title="Reading this screen">Start with size (market cap), then valuation (P/E, EV/EBITDA) and quality (margins, ROE). Compare against peers in <b>RV</b> before deciding anything is cheap or expensive.</LearnNote>
      <div className="flex flex-wrap gap-1.5 items-center" data-no-export="true">
        {['GP', 'FA', 'RV', 'DCF', 'EE', 'NEWS'].map((f) => <Btn key={f} size="xs" onClick={() => useWorkspace.getState().openFunction(f, { symbol, kind: 'equity' })}>{f}</Btn>)}
        <span className="ml-auto flex gap-2">{prof.data && <SourceBadge meta={prof.data.meta} />}{met.data && <SourceBadge meta={met.data.meta} compact />}</span>
      </div>
    </div>
  );
}

function MetricsGrid({ m, p, q }: { m: Metrics; p?: Profile; q?: Quote }) {
  const mcap = m.marketCap ?? p?.marketCap;
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-2 border border-line rounded p-2">
      <Stat label="Market cap" info="market-cap" value={fmtMoney(mcap)} />
      <Stat label="EV" info="ev" value={fmtMoney(m.enterpriseValue)} />
      <Stat label="P/E (TTM)" info="pe" value={fmtMult(m.pe)} />
      <Stat label="Fwd P/E" info="forward-pe" value={fmtMult(m.forwardPe)} />
      <Stat label="EV/EBITDA" info="ev-ebitda" value={fmtMult(m.evEbitda)} />
      <Stat label="P/S" info="ps" value={fmtMult(m.ps)} />
      <Stat label="P/B" info="pb" value={fmtMult(m.pb)} />
      <Stat label="EPS (TTM)" info="eps" value={isNum(m.eps) ? `$${m.eps.toFixed(2)}` : '—'} />
      <Stat label="Gross margin" info="gross-margin" value={fmtPct(m.grossMargin, 1)} />
      <Stat label="Op. margin" info="operating-margin" value={fmtPct(m.operatingMargin, 1)} />
      <Stat label="Net margin" info="net-margin" value={fmtPct(m.netMargin, 1)} />
      <Stat label="ROE" info="roe" value={fmtPct(m.roe, 1)} />
      <Stat label="Rev growth" info="yoy" value={fmtPct(m.revenueGrowth, 1)} valueClass={signClass(m.revenueGrowth)} />
      <Stat label="Div yield" info="dividend-yield" value={fmtPct(m.dividendYield, 2)} />
      <Stat label="Beta" info="beta" value={isNum(m.beta) ? m.beta.toFixed(2) : '—'} />
      <Stat label="Debt/Equity" info="debt-to-equity" value={isNum(m.debtToEquity) ? m.debtToEquity.toFixed(2) : '—'} />
      {q?.volume !== undefined && <Stat label="Volume" info="volume" value={fmtCompact(q.volume, 1)} />}
      {p?.employees !== undefined && <Stat label="Employees" value={fmtCompact(p.employees, 0)} />}
    </div>
  );
}

function RangeBar({ m, price }: { m: Metrics; price?: number }) {
  if (!isNum(m.high52) || !isNum(m.low52) || !isNum(price)) return null;
  const pos = Math.max(0, Math.min(1, (price - m.low52) / (m.high52 - m.low52)));
  return (
    <div className="px-1">
      <div className="flex justify-between text-[10px] text-muted"><span>52w low {fmtPrice(m.low52)}</span><span>52-week range</span><span>52w high {fmtPrice(m.high52)}</span></div>
      <div className="relative h-1.5 rounded bg-gradient-to-r from-red-900 via-zinc-700 to-emerald-900 mt-0.5">
        <div className="absolute -top-1 w-0.5 h-3.5 bg-accent" style={{ left: `${pos * 100}%` }} />
      </div>
    </div>
  );
}

/** Generate a plain-English summary from the numbers. */
function buildSummary(p: Profile, m: Metrics, q?: Quote): string[] {
  const out: string[] = [];
  const mcap = m.marketCap ?? p.marketCap;
  const size = !isNum(mcap) ? '' : mcap > 200e9 ? 'a mega-cap' : mcap > 10e9 ? 'a large-cap' : mcap > 2e9 ? 'a mid-cap' : 'a small-cap';
  out.push(`${p.name} is ${size || 'a'} ${p.sector ? p.sector.toLowerCase() + ' ' : ''}company${isNum(mcap) ? ` valued at ${fmtMoney(mcap)}` : ''}.`);
  if (isNum(m.pe) && m.pe > 0) {
    const verdict = m.pe > 35 ? 'a high multiple — the market expects strong growth (or it is pricey)' : m.pe > 22 ? 'above the long-run market average (~16–20×), implying growth expectations' : m.pe > 12 ? 'roughly in line with the broad market' : 'a low multiple — the market expects little growth, or sees risk';
    out.push(`It trades at ${m.pe.toFixed(1)}× its last year of earnings: ${verdict}. Compare with peers in RV.`);
  } else if (isNum(m.pe) && m.pe <= 0) out.push('It currently has negative earnings, so P/E is not meaningful; look at P/S or EV/Revenue.');
  if (isNum(m.netMargin)) out.push(`It keeps about $${(m.netMargin * 100).toFixed(0)} of profit for every $100 of sales${isNum(m.roe) ? ` and earns a ${fmtPct(m.roe, 0)} return on shareholders' equity` : ''}.`);
  if (isNum(m.high52) && q?.price) {
    const off = q.price / m.high52 - 1;
    out.push(off > -0.05 ? 'The share price is near its 52-week high.' : `The share price is ${fmtPct(-off, 0)} below its 52-week high.`);
  }
  if (isNum(m.dividendYield) && m.dividendYield > 0.005) out.push(`It pays a ${fmtPct(m.dividendYield, 1)} dividend yield.`);
  return out;
}

function CryptoDES({ symbol }: { symbol: string }) {
  const id = cg.CG_IDS[symbol];
  const coin = useData(id ? `cgcoin:${id}` : null, () => cg.coin(id!), { maxAgeMs: 3_600_000 });
  if (!id) return <div className="p-3 text-muted">No description mapping for {symbol}. Try GP for its chart.</div>;
  if (coin.error) return <DataState error={coin.error} onRetry={coin.reload} what="CoinGecko" />;
  if (!coin.data) return <Skeleton rows={8} />;
  const c = coin.data;
  const md = c.market_data;
  const supplyPct = md.max_supply ? md.circulating_supply / md.max_supply : undefined;
  const text = (c.description?.en ?? '').replace(/<[^>]+>/g, '').split(/\r?\n\r?\n/).slice(0, 3).join('\n\n');
  return (
    <div className="p-2 space-y-2">
      <div className="text-[14px] text-white font-semibold">{c.name} <span className="num text-accent text-[12px]">{symbol}</span></div>
      <Summary lines={[
        `${c.name} has a market value of ${fmtMoney(md.market_cap.usd)} at ${fmtPrice(md.current_price.usd)} per coin.`,
        md.max_supply ? `${fmtPct(supplyPct, 0)} of the maximum ${fmtCompact(md.max_supply, 1)} coins already exist, so future dilution is ${supplyPct! > 0.9 ? 'small' : 'meaningful'}.` : 'It has no fixed maximum supply, so new coins can keep being issued.',
        `It is ${fmtPct(1 - md.current_price.usd / md.ath.usd, 0)} below its all-time high of ${fmtPrice(md.ath.usd)}.`,
      ]} />
      <div className="grid grid-cols-3 gap-2 border border-line rounded p-2">
        <Stat label="Market cap" info="market-cap" value={fmtMoney(md.market_cap.usd)} />
        <Stat label="Fully diluted" info="fdv" value={fmtMoney(md.fully_diluted_valuation?.usd)} />
        <Stat label="Circulating" info="circulating-supply" value={fmtCompact(md.circulating_supply, 2)} />
        <Stat label="Max supply" info="circulating-supply" value={md.max_supply ? fmtCompact(md.max_supply, 2) : '∞'} />
        <Stat label="All-time high" info="ath" value={fmtPrice(md.ath.usd)} />
        <Stat label="Genesis" value={c.genesis_date ?? '—'} />
      </div>
      <Section title="About"><p className="text-[12px] leading-relaxed text-zinc-300 whitespace-pre-line">{text || 'No description.'}</p></Section>
      <div className="text-[10px] text-muted">Source: CoinGecko · {c.categories?.slice(0, 4).join(', ')}</div>
    </div>
  );
}
