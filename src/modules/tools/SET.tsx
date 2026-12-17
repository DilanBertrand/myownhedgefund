/**
 * SET — API keys (stored only in localStorage), data-source status, behaviour settings.
 */
import { useState } from 'react';
import { useSettings, type ProviderId } from '../../store/settings';
import { Section, Btn, Toggle, Input, Badge, NumInput, Field } from '../../components/ui';
import { LearnNote } from '../../components/learn';
import { cacheClear } from '../../lib/data/cache';
import { invalidateAll } from '../../lib/data/useData';
import { usedToday, LIMITS } from '../../lib/data/rateLimit';
import { finnhub, fmp, av, td, polygon, cg, fred } from '../../lib/data/market';
import * as tradier from '../../lib/data/providers/tradier';

interface ProviderInfo { id: ProviderId; name: string; url: string; free: string; unlocks: string; test: () => Promise<unknown>; optional?: boolean }

const PROVIDERS: ProviderInfo[] = [
  { id: 'finnhub', name: 'Finnhub', url: 'https://finnhub.io/register', free: '60 calls/min', unlocks: 'Real-time US quotes, live trades (watchlist), company profile, key ratios + 10-year ratio history, peers, news, earnings surprises, analyst ratings, insider trades. Recommended first key.', test: () => finnhub.quote('AAPL') },
  { id: 'twelvedata', name: 'Twelve Data', url: 'https://twelvedata.com/pricing', free: '800 calls/day, 8/min', unlocks: 'Price history for charts (daily up to ~20 years, plus intraday 1D/5D) for stocks and ETFs. Recommended second key.', test: () => td.quote('AAPL') },
  { id: 'fmp', name: 'Financial Modeling Prep', url: 'https://site.financialmodelingprep.com/developer/docs', free: '250 calls/day', unlocks: 'Financial statements (FA), business descriptions, TTM ratios, screener universe, EOD history.', test: () => fmp.quote('AAPL') },
  { id: 'alphavantage', name: 'Alpha Vantage', url: 'https://www.alphavantage.co/support/#api-key', free: '25 calls/day', unlocks: 'Long statement history (up to ~20 years), earnings with estimates, news sentiment, macro series (CPI, GDP, unemployment, Fed funds), Treasury yields fallback.', test: () => av.quote('IBM') },
  { id: 'polygon', name: 'Polygon.io (Massive)', url: 'https://polygon.io/dashboard/signup', free: '5 calls/min', unlocks: 'Backup EOD history (2 years), ticker details/descriptions, news.', test: () => polygon.quote('AAPL') },
  { id: 'fred', name: 'FRED (St. Louis Fed)', url: 'https://fred.stlouisfed.org/docs/api/api_key.html', free: 'Generous', unlocks: 'M2, credit spreads, full Treasury curve history, all macro series. FRED blocks browsers, so it ALSO needs a CORS proxy (below).', test: () => fred.series('DGS10', '2024-01-01') },
  { id: 'coingecko', name: 'CoinGecko demo key', url: 'https://www.coingecko.com/en/api/pricing', free: '30 calls/min', unlocks: 'Optional: higher crypto limits. Crypto works without it.', test: () => cg.global(), optional: true },
  { id: 'tradier', name: 'Tradier (sandbox)', url: 'https://developer.tradier.com/user/sign_up', free: 'Developer sandbox', unlocks: 'Optional: delayed US option chains for OMON/IVS. May need the CORS proxy. You can always import a chain from CSV instead.', test: () => tradier.expirations('AAPL'), optional: true },
];

function KeyRow({ p }: { p: ProviderInfo }) {
  const key = useSettings((s) => s.keys[p.id] ?? '');
  const setKey = useSettings((s) => s.setKey);
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true); setStatus(null);
    try { await p.test(); setStatus({ ok: true, msg: 'Working' }); }
    catch (e) { setStatus({ ok: false, msg: e instanceof Error ? e.message : String(e) }); }
    setBusy(false);
  };
  const lim = LIMITS[p.id];
  return (
    <div className="border-b border-line/60 py-2 space-y-1">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-zinc-100 font-semibold w-44">{p.name}</span>
        {key ? <Badge tone="ok">key set</Badge> : <Badge>{p.optional ? 'optional' : 'no key'}</Badge>}
        <span className="text-[10px] text-muted">Free tier: {p.free}{lim?.perDay ? ` · used today ${usedToday(p.id)}/${lim.perDay}` : ''}</span>
        <a href={p.url} target="_blank" rel="noreferrer noopener" className="ml-auto text-[11px] text-accent hover:underline">Get a free key ↗</a>
      </div>
      <p className="text-[11px] text-zinc-400">{p.unlocks}</p>
      <div className="flex gap-1.5 items-center">
        <Input type={show ? 'text' : 'password'} value={key} onChange={(e) => setKey(p.id, e.target.value)} placeholder="Paste API key" className="flex-1 min-w-0" autoComplete="off" spellCheck={false} />
        <Btn size="xs" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</Btn>
        <Btn size="xs" onClick={test} disabled={!key || busy}>{busy ? 'Testing…' : 'Test'}</Btn>
        {key && <Btn size="xs" variant="ghost" onClick={() => { setKey(p.id, ''); setStatus(null); }}>Clear</Btn>}
      </div>
      {status && <div className={`text-[11px] ${status.ok ? 'text-up' : 'text-slate-300'}`}>{status.ok ? '✓ ' : '✗ '}{status.msg}</div>}
    </div>
  );
}

const KEYLESS = [
  ['Binance', 'Live crypto prices, candles, order book and trades (WebSocket). Falls back to the data-api.binance.vision mirror if binance.com is blocked in your region.'],
  ['CoinGecko', 'Crypto market overview, dominance, coin descriptions.'],
  ['Binance Futures', 'Funding rates and open interest (blocked in some regions such as the US).'],
  ['mempool.space', 'Bitcoin on-chain stats: hashrate, fees, blocks.'],
  ['ECB via Frankfurter', 'Daily FX reference rates: cross-rate matrix, converter, DXY.'],
  ['US Treasury', 'Daily par yield curve (if your browser can reach home.treasury.gov) and Fiscal Data average interest rates.'],
];

export default function SET() {
  const s = useSettings();
  const [cleared, setCleared] = useState<number | null>(null);
  return (
    <div className="p-2 space-y-2 text-[12px]">
      <LearnNote title="Your keys are private">Keys are saved only in this browser's localStorage and sent only to the provider they belong to. They are never part of the website's code. Clearing your browser data deletes them.</LearnNote>
      <Section title="API keys (all have free tiers)">
        {PROVIDERS.map((p) => <KeyRow key={p.id} p={p} />)}
      </Section>
      <Section title="Works without any key">
        <ul className="space-y-0.5 text-[11px]">{KEYLESS.map(([n, d]) => <li key={n}><b className="text-zinc-200">{n}</b> — <span className="text-zinc-400">{d}</span></li>)}</ul>
      </Section>
      <Section title="Behaviour">
        <div className="space-y-2">
          <Toggle checked={s.learnMode} onChange={(v) => s.set({ learnMode: v })} label="Learn mode — show inline explanations (off = clean pro view)" />
          <Toggle checked={s.demoFallback} onChange={(v) => s.set({ demoFallback: v })} label="Show clearly-labelled DEMO data when no provider can answer" />
          <div className="grid grid-cols-2 gap-2 max-w-md">
            <Field label="Risk-free rate (used in Sharpe, options, CAPM)" info="risk-free-rate"><NumInput pct value={s.riskFreeRate} onChange={(v) => s.set({ riskFreeRate: v })} /></Field>
          </div>
          <Field label="Equity provider order (first that answers wins)">
            <div className="flex flex-wrap gap-1">
              {s.equityOrder.map((p, i) => (
                <span key={p} className="inline-flex items-center gap-1 border border-line rounded px-1.5 py-0.5 text-[11px]">
                  {i + 1}. {p}
                  {i > 0 && <button className="text-muted hover:text-accent" title="Move earlier" onClick={() => { const o = [...s.equityOrder]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; s.set({ equityOrder: o }); }}>◀</button>}
                </span>
              ))}
            </div>
          </Field>
        </div>
      </Section>
      <Section title="CORS proxy (advanced, optional)">
        <div className="space-y-1.5">
          <p className="text-[11px] text-zinc-400">Some sources (FRED, sometimes Treasury.gov and Tradier) don't allow requests from web pages. If you run your own tiny proxy (see README: a free 10-line Cloudflare Worker), enter its URL prefix here. Use <span className="num">{'{url}'}</span> as a placeholder, or the target URL is appended URL-encoded. Only use a proxy you control — it can see the requests (including keys) passing through.</p>
          <Input value={s.corsProxy} onChange={(e) => s.set({ corsProxy: e.target.value.trim() })} placeholder="https://my-proxy.example.workers.dev/?url=" className="w-full" />
          <div className="flex gap-3 flex-wrap">
            <Toggle checked={s.proxyFor.fred} onChange={(v) => s.set({ proxyFor: { ...s.proxyFor, fred: v } })} label="Use for FRED" />
            <Toggle checked={s.proxyFor.treasury} onChange={(v) => s.set({ proxyFor: { ...s.proxyFor, treasury: v } })} label="Use for Treasury.gov" />
            <Toggle checked={s.proxyFor.tradier} onChange={(v) => s.set({ proxyFor: { ...s.proxyFor, tradier: v } })} label="Use for Tradier" />
          </div>
        </div>
      </Section>
      <Section title="Cache">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-zinc-400">Responses are cached in your browser (IndexedDB) to save your free quotas and load instantly.</span>
          <Btn onClick={async () => { const n = await cacheClear(); invalidateAll(); setCleared(n); }}>Clear cache</Btn>
          {cleared !== null && <span className="text-[11px] text-up">Cleared {cleared} entries.</span>}
        </div>
      </Section>
    </div>
  );
}
