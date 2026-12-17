/**
 * EQS — equity screener over ~100 large US companies. Filters, explained
 * presets, sorting and CSV export. Ratios are loaded once and cached.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useParam } from '../../components/PanelContext';
import { getMetrics } from '../../lib/data/market';
import { SCREEN_UNIVERSE } from '../../lib/data/universe';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Section, Btn, Badge, Select } from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtMoney, fmtMult, fmtPct, heatColor, isNum } from '../../lib/format';
import { useWorkspace } from '../../store/workspace';
import type { Metrics } from '../../lib/data/types';

type Row = Metrics & { name: string; sector: string; demo?: boolean; source?: string };

/* A tiny shared store so the universe loads once even if several screeners are open. */
const store = { rows: new Map<string, Row>(), loading: false, done: 0, failed: 0, listeners: new Set<() => void>(), version: 0 };
const emit = () => { store.version++; store.listeners.forEach((l) => l()); };
async function loadUniverse(force = false) {
  if (store.loading || (!force && store.rows.size >= SCREEN_UNIVERSE.length)) return;
  store.loading = true; store.done = 0; store.failed = 0; emit();
  const queue = [...SCREEN_UNIVERSE];
  // A few workers in parallel; the HTTP layer's rate limiter paces them per provider.
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const u = queue.shift()!;
      try {
        const m = await getMetrics(u.symbol);
        store.rows.set(u.symbol, { ...m.data, symbol: u.symbol, name: u.name, sector: u.sector, demo: m.meta.demo, source: m.meta.source });
      } catch { store.failed++; }
      store.done++; emit();
    }
  }));
  store.loading = false; emit();
}
const subscribe = (l: () => void) => { store.listeners.add(l); return () => { store.listeners.delete(l); }; };

interface Filters { sector: string; mcapMin: number; peMax: number; evEbitdaMax: number; psMax: number; roeMin: number; opMarginMin: number; growthMin: number; divMin: number; deMax: number; betaMax: number }
const ANY: Filters = { sector: 'All', mcapMin: 0, peMax: 0, evEbitdaMax: 0, psMax: 0, roeMin: -1, opMarginMin: -1, growthMin: -1, divMin: 0, deMax: 0, betaMax: 0 };

const PRESETS: { id: string; name: string; why: string; f: Partial<Filters> }[] = [
  { id: 'value', name: 'Value', why: 'Cheap on earnings and cash flow (low P/E and EV/EBITDA) but still profitable. Value investors bet the market is too pessimistic.', f: { peMax: 15, evEbitdaMax: 10, roeMin: 0.08 } },
  { id: 'quality', name: 'Quality', why: 'High returns on equity, fat margins and modest debt — businesses with a durable advantage ("moat").', f: { roeMin: 0.2, opMarginMin: 0.2, deMax: 1.5 } },
  { id: 'growth', name: 'Growth', why: 'Revenue growing fast. Investors pay up for growth, so expect high multiples.', f: { growthMin: 0.15 } },
  { id: 'garp', name: 'GARP', why: '"Growth at a reasonable price": decent growth without a sky-high P/E — a middle path between value and growth.', f: { growthMin: 0.08, peMax: 25, roeMin: 0.12 } },
  { id: 'dividend', name: 'Dividend income', why: 'Pays a meaningful dividend from a profitable, not over-borrowed business, for investors who want regular cash.', f: { divMin: 0.025, roeMin: 0.1, deMax: 2 } },
  { id: 'defensive', name: 'Low volatility', why: 'Low beta stocks tend to fall less in sell-offs (and rise less in rallies).', f: { betaMax: 0.8 } },
];

export default function EQS() {
  useSyncExternalStore(subscribe, () => store.version);
  const [f, setF] = useParam<Filters>('filters', ANY);
  const [preset, setPreset] = useParam<string>('preset', '');
  const [showSetup, setShowSetup] = useState(false);
  useEffect(() => { loadUniverse(); }, []);
  const rows = [...store.rows.values()];
  const anyDemo = rows.some((r) => r.demo);
  const set = (p: Partial<Filters>) => { setF({ ...f, ...p }); setPreset(''); };
  const sectors = useMemo(() => ['All', ...new Set(SCREEN_UNIVERSE.map((u) => u.sector))], []);

  const pass = (r: Row) => {
    // A filter left at its "any" value is skipped. Missing data fails an active filter.
    const ok = (active: boolean, v: number | undefined, test: (v: number) => boolean) => !active || (isNum(v) && test(v));
    return (f.sector === 'All' || r.sector === f.sector)
      && ok(f.mcapMin > 0, r.marketCap, (v) => v >= f.mcapMin)
      && ok(f.peMax > 0, r.pe, (v) => v > 0 && v <= f.peMax)
      && ok(f.evEbitdaMax > 0, r.evEbitda, (v) => v > 0 && v <= f.evEbitdaMax)
      && ok(f.psMax > 0, r.ps, (v) => v > 0 && v <= f.psMax)
      && ok(f.roeMin > -1, r.roe, (v) => v >= f.roeMin)
      && ok(f.opMarginMin > -1, r.operatingMargin, (v) => v >= f.opMarginMin)
      && ok(f.growthMin > -1, r.revenueGrowth, (v) => v >= f.growthMin)
      && ok(f.divMin > 0, r.dividendYield, (v) => v >= f.divMin)
      && ok(f.deMax > 0, r.debtToEquity, (v) => v <= f.deMax)
      && ok(f.betaMax > 0, r.beta, (v) => v <= f.betaMax);
  };
  const hits = rows.filter(pass);
  const p = PRESETS.find((x) => x.id === preset);

  const pctCol = (key: keyof Metrics, label: string, info: string, scale = 0.3): Column<Row> => ({ key, label, info, value: (r) => r[key] as number, render: (r) => <span className="num">{fmtPct(r[key] as number, 1)}</span>, bg: (r) => (isNum(r[key]) ? heatColor(r[key] as number, scale) : undefined) });
  const multCol = (key: keyof Metrics, label: string, info: string): Column<Row> => ({ key, label, info, value: (r) => r[key] as number, render: (r) => <span className="num">{fmtMult(r[key] as number)}</span> });
  const columns: Column<Row>[] = [
    { key: 'symbol', label: 'Ticker', align: 'left', sticky: true, value: (r) => r.symbol, render: (r) => <button className="num text-accent hover:underline" onClick={() => useWorkspace.getState().openFunction('DES', { symbol: r.symbol, kind: 'equity' })}>{r.symbol}</button> },
    { key: 'name', label: 'Name', align: 'left', value: (r) => r.name, render: (r) => <span className="truncate inline-block max-w-[140px] align-bottom text-zinc-300">{r.name}</span> },
    { key: 'sector', label: 'Sector', align: 'left', value: (r) => r.sector, render: (r) => <span className="text-muted">{r.sector}</span> },
    { key: 'mcap', label: 'Mkt cap', info: 'market-cap', value: (r) => r.marketCap, render: (r) => <span className="num">{fmtMoney(r.marketCap)}</span> },
    multCol('pe', 'P/E', 'pe'), multCol('evEbitda', 'EV/EBITDA', 'ev-ebitda'), multCol('ps', 'P/S', 'ps'),
    pctCol('roe', 'ROE', 'roe'), pctCol('operatingMargin', 'Op mgn', 'operating-margin'), pctCol('revenueGrowth', 'Rev gr', 'yoy'), pctCol('dividendYield', 'Div yld', 'dividend-yield', 0.05),
    { key: 'de', label: 'D/E', info: 'debt-to-equity', value: (r) => r.debtToEquity, render: (r) => <span className="num">{isNum(r.debtToEquity) ? r.debtToEquity.toFixed(2) : '—'}</span> },
    { key: 'beta', label: 'Beta', info: 'beta', value: (r) => r.beta, render: (r) => <span className="num">{isNum(r.beta) ? r.beta.toFixed(2) : '—'}</span> },
    pctCol('return52w', '1Y return', 'return', 0.4),
  ];

  const num = (label: string, info: string, v: number, onChange: (v: number) => void, pct: boolean, anyVal: number, placeholder: string) => (
    <label className="flex flex-col gap-0.5 text-[10px] uppercase tracking-wide text-muted">
      <span className="flex items-center gap-1">{label}<Info id={info} /></span>
      <input type="number" step={pct ? 1 : 0.5} placeholder={placeholder} className="w-full bg-ink border border-line rounded px-1.5 py-0.5 num text-[12px] text-zinc-100 normal-case"
        value={v === anyVal ? '' : pct ? +(v * 100).toFixed(2) : v}
        onChange={(e) => { const x = parseFloat(e.target.value); onChange(Number.isFinite(x) ? (pct ? x / 100 : x) : anyVal); }} />
    </label>
  );

  return (
    <div className="p-2 space-y-2">
      <div className="flex flex-wrap gap-1 items-center">
        <span className="text-[10px] uppercase tracking-wider text-muted mr-1">Presets</span>
        {PRESETS.map((x) => <Btn key={x.id} size="xs" variant={preset === x.id ? 'primary' : 'default'} onClick={() => { setF({ ...ANY, ...x.f }); setPreset(x.id); }}>{x.name}</Btn>)}
        <Btn size="xs" variant="ghost" onClick={() => { setF(ANY); setPreset(''); }}>Clear</Btn>
        <span className="ml-auto flex items-center gap-2 text-[10px] text-muted">
          {store.loading ? <span>Loading ratios {store.done}/{SCREEN_UNIVERSE.length}…</span> : <span>{rows.length} stocks loaded{store.failed ? `, ${store.failed} failed` : ''}</span>}
          {anyDemo && <Badge tone="demo" title="No equity key: ratios are synthetic DEMO data">DEMO</Badge>}
          {!store.loading && <button className="hover:text-accent" onClick={() => loadUniverse(true)}>↻ reload</button>}
          <button className="hover:text-accent" onClick={() => setShowSetup(!showSetup)}>About the data</button>
        </span>
      </div>
      {store.loading && <div className="h-1 bg-panel2 rounded overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${(store.done / SCREEN_UNIVERSE.length) * 100}%` }} /></div>}
      {showSetup && <LearnNote title="Data">The universe is about 100 of the largest US companies (roughly the S&P 100). Ratios come from Finnhub (free key, ~2 minutes to load the first time at the free rate limit) or FMP/Alpha Vantage, and are cached in your browser for a day. Without a key you see DEMO numbers.</LearnNote>}
      {p && <Summary lines={[`${p.name}: ${p.why}`, `${hits.length} of ${rows.length} stocks pass.${hits.length === 0 ? ' Loosen a filter to see results.' : ''}`]} />}
      <Section title="Filters">
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          <label className="flex flex-col gap-0.5 text-[10px] uppercase tracking-wide text-muted">Sector<Select value={f.sector} onChange={(v) => set({ sector: v })} options={sectors.map((s) => ({ value: s, label: s }))} /></label>
          {num('Mkt cap ≥ $bn', 'market-cap', f.mcapMin / 1e9 || 0, (v) => set({ mcapMin: v * 1e9 }), false, 0, 'any')}
          {num('P/E ≤', 'pe', f.peMax, (v) => set({ peMax: v }), false, 0, 'any')}
          {num('EV/EBITDA ≤', 'ev-ebitda', f.evEbitdaMax, (v) => set({ evEbitdaMax: v }), false, 0, 'any')}
          {num('P/S ≤', 'ps', f.psMax, (v) => set({ psMax: v }), false, 0, 'any')}
          {num('ROE ≥ %', 'roe', f.roeMin, (v) => set({ roeMin: v }), true, -1, 'any')}
          {num('Op margin ≥ %', 'operating-margin', f.opMarginMin, (v) => set({ opMarginMin: v }), true, -1, 'any')}
          {num('Rev growth ≥ %', 'yoy', f.growthMin, (v) => set({ growthMin: v }), true, -1, 'any')}
          {num('Div yield ≥ %', 'dividend-yield', f.divMin, (v) => set({ divMin: v }), true, 0, 'any')}
          {num('Debt/Eq ≤', 'debt-to-equity', f.deMax, (v) => set({ deMax: v }), false, 0, 'any')}
          {num('Beta ≤', 'beta', f.betaMax, (v) => set({ betaMax: v }), false, 0, 'any')}
        </div>
      </Section>
      <DataTable rows={hits} columns={columns} rowKey={(r) => r.symbol} csvName="screener" initialSort="mcap" toolbar={<span className="text-[11px] text-zinc-300">{hits.length} results</span>} empty={store.loading ? 'Loading…' : 'No stocks match these filters.'} />
      <LearnNote title="Using a screener">A screen narrows ~100 companies to a short list worth researching — it is the start of the work, not the answer. Click a ticker to open its description, then check FA, RV and DCF.</LearnNote>
    </div>
  );
}
