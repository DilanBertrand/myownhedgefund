/**
 * W — Watchlists with live updates (Binance WebSocket for crypto, Finnhub WebSocket
 * for US stocks when a key is set, otherwise polling), % change heatmap and sparklines.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { useUser } from '../../store/user';
import { useWorkspace, GROUPS, type GroupId } from '../../store/workspace';
import { useSettings } from '../../store/settings';
import { useData } from '../../lib/data/useData';
import { getQuotes, getCandles, binance, finnhub, toSecurity } from '../../lib/data/market';
import type { Security, Quote } from '../../lib/data/types';
import { useParam } from '../../components/PanelContext';
import { DataTable, type Column } from '../../components/DataTable';
import { Sparkline } from '../../components/Sparkline';
import { Badge, Btn, Select } from '../../components/ui';
import { LearnNote } from '../../components/learn';
import { fmtPrice, fmtPct, heatColor, signClass } from '../../lib/format';
import { parseCommand } from '../../lib/learn/command';

function Spark({ sec }: { sec: Security }) {
  const s = useData(`spark:${sec.kind}:${sec.symbol}`, () => getCandles(sec, '1M', '1day'), { maxAgeMs: 30 * 60_000 });
  if (!s.data) return <span className="inline-block w-[70px] h-[16px] skeleton opacity-40" />;
  return <span className={s.data.meta.demo ? 'opacity-40' : ''} title={s.data.meta.demo ? 'DEMO sparkline' : `1 month · ${s.data.meta.source}`}><Sparkline data={s.data.data.map((c) => c.close)} width={70} height={16} /></span>;
}

export default function W() {
  const { watchlists, activeWatchlist, setActiveWatchlist, addToWatchlist, removeFromWatchlist, createWatchlist, deleteWatchlist } = useUser();
  const list = watchlists.find((w) => w.id === activeWatchlist) ?? watchlists[0];
  const [target, setTarget] = useParam<GroupId>('target', 'amber');
  const [add, setAdd] = useState('');
  const hasFinnhub = !!useSettings((s) => s.keys.finnhub);
  const items = list?.items ?? [];
  const key = items.map((i) => i.symbol).join(',');
  const q = useData(`wq:${key}`, () => getQuotes(items), { refreshMs: hasFinnhub ? 60_000 : 30_000, maxAgeMs: 15_000 });
  const [live, setLive] = useState<Record<string, number>>({});
  const flash = useRef<Record<string, 'up' | 'down'>>({});

  // Live crypto prices
  useEffect(() => {
    const cryptos = items.filter((i) => i.kind === 'crypto');
    if (!cryptos.length) return;
    return binance.stream(cryptos.map((c) => `${binance.pair(c.symbol).toLowerCase()}@miniTicker`), (_s, d) => {
      const x = d as { s: string; c: string };
      const sym = x.s.replace(/USDT$/, '');
      setLive((l) => { if (l[sym] !== undefined && +x.c !== l[sym]) flash.current[sym] = +x.c > l[sym] ? 'up' : 'down'; return { ...l, [sym]: +x.c }; });
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live US stock trades (Finnhub WebSocket, needs key)
  useEffect(() => {
    if (!hasFinnhub) return;
    const eq = items.filter((i) => i.kind === 'equity').map((i) => i.symbol);
    return finnhub.subscribeTrades(eq, (sym, price) => setLive((l) => { if (l[sym] !== undefined && price !== l[sym]) flash.current[sym] = price > l[sym] ? 'up' : 'down'; return { ...l, [sym]: price }; }));
  }, [key, hasFinnhub]); // eslint-disable-line react-hooks/exhaustive-deps

  type Row = { sec: Security; q?: Quote; demo?: boolean; err?: string; price?: number; pct?: number };
  const rows: Row[] = useMemo(() => items.map((sec) => {
    const r = q.data?.[sec.symbol];
    const quote = r && 'data' in r ? r.data : undefined;
    const lp = live[sec.symbol];
    const price = lp ?? quote?.price;
    const prev = quote?.prevClose ?? (quote ? quote.price - quote.change : undefined);
    const pct = lp !== undefined && prev ? lp / prev - 1 : quote?.changePct;
    return { sec, q: quote, demo: r && 'meta' in r ? r.meta.demo : false, err: r && 'error' in r ? r.error : undefined, price, pct };
  }), [items, q.data, live]);

  const cols: Column<Row>[] = [
    { key: 'sym', label: 'Ticker', value: (r) => r.sec.symbol, render: (r) => (
      <span className="inline-flex items-center gap-1"><span className="num text-zinc-100">{r.sec.symbol}</span>{r.demo && <Badge tone="demo">D</Badge>}<span className="text-[9px] text-muted uppercase">{r.sec.kind === 'equity' ? '' : r.sec.kind}</span></span>) },
    { key: 'last', label: 'Last', value: (r) => r.price, render: (r) => <span className={clsx(flash.current[r.sec.symbol] === 'up' && 'flash-up', flash.current[r.sec.symbol] === 'down' && 'flash-down')} key={r.price}>{r.err ? <span className="text-zinc-600" title={r.err}>n/a</span> : fmtPrice(r.price)}</span> },
    { key: 'chg', label: 'Chg %', value: (r) => r.pct, bg: (r) => heatColor(r.pct, 0.04), render: (r) => <span className={signClass(r.pct)}>{fmtPct(r.pct, 2, true)}</span> },
    { key: 'spark', label: '1M', value: () => '', render: (r) => <Spark sec={r.sec} />, align: 'center' },
    { key: 'x', label: '', value: () => '', render: (r) => <button className="text-zinc-600 hover:text-slate-400" title="Remove" onClick={(e) => { e.stopPropagation(); removeFromWatchlist(list.id, r.sec.symbol); }}>×</button>, width: 14 },
  ];

  const doAdd = () => {
    const p = parseCommand(add);
    const sec = p.security ?? (add.trim() ? toSecurity(add.trim()) : undefined);
    if (sec && list) addToWatchlist(list.id, sec);
    setAdd('');
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-1 px-1.5 py-1 border-b border-line flex-wrap">
        <Select value={list?.id ?? ''} onChange={setActiveWatchlist} options={watchlists.map((w) => ({ value: w.id, label: w.name }))} />
        <Btn size="xs" onClick={() => { const n = prompt('New watchlist name'); if (n) createWatchlist(n); }}>+ List</Btn>
        {watchlists.length > 1 && <Btn size="xs" variant="ghost" onClick={() => { if (confirm(`Delete watchlist "${list.name}"?`)) deleteWatchlist(list.id); }}>Delete</Btn>}
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted" title="Clicking a row loads it into this colour group">
          → {GROUPS.map((g) => <button key={g.id} onClick={() => setTarget(g.id)} className={clsx('w-3 h-3 rounded-sm', target === g.id && 'ring-1 ring-white')} style={{ background: g.color }} />)}
        </span>
      </div>
      <div className="flex gap-1 px-1.5 py-1">
        <input value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doAdd()} placeholder="Add ticker (e.g. TSLA, SOL CRYPTO, GBPUSD)" className="flex-1 min-w-0 bg-ink border border-line rounded px-1.5 text-[11px] num" />
        <Btn size="xs" onClick={doAdd}>Add</Btn>
      </div>
      <div className="flex-1 min-h-0 overflow-auto px-1">
        <DataTable rows={rows} columns={cols} rowKey={(r) => r.sec.symbol} csvName={`watchlist-${list?.name ?? ''}`}
          onRowClick={(r) => { const ws = useWorkspace.getState(); ws.focus(ws.panels.find((p) => p.group === target)?.id ?? ''); useWorkspace.setState({ groups: { ...ws.groups, [target]: r.sec } }); }} />
        <LearnNote className="mt-2">Green/red cell shading is a heatmap of today's % change — darker = bigger move. Click a row to load it into every panel linked to the selected colour. Crypto updates live; stocks update live with a Finnhub key, otherwise every 30–60s.</LearnNote>
      </div>
    </div>
  );
}
