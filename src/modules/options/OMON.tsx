/**
 * OMON — option chain: calls on the left, puts on the right, strikes in the
 * middle, with IV and delta computed locally for every contract.
 */
import { useMemo } from 'react';
import { useParam } from '../../components/PanelContext';
import { useSettings } from '../../store/settings';
import { useWorkspace } from '../../store/workspace';
import { bsGreeks } from '../../lib/quant/options';
import { Summary, LearnNote, Info } from '../../components/learn';
import { Select, Stat } from '../../components/ui';
import { DataState, Skeleton } from '../../components/data';
import { downloadCsv, stamp } from '../../lib/export';
import { fmtNum, fmtPct, fmtPrice, isNum, fmtCompact } from '../../lib/format';
import { useSec } from '../shared';
import { useChain, mid } from './chain';
import { ChainSource } from './ChainSource';
import type { OptionQuote } from '../../lib/data/types';

export default function OMON() {
  const sec = useSec();
  const r = useSettings((s) => s.riskFreeRate);
  const res = useChain(sec.symbol, sec.kind, r);
  const expiries = useMemo(() => [...new Set(res.chain?.quotes.map((q) => q.expiry) ?? [])].sort(), [res.chain]);
  const [exp, setExp] = useParam<string>('expiry', '');
  const [range, setRange] = useParam<string>('range', '12');
  if (!res.chain) return res.error ? <DataState error={res.error} onRetry={res.reload} what="underlying price" /> : <div className="p-2"><Skeleton rows={12} /></div>;
  const expiry = expiries.includes(exp) ? exp : expiries.find((e) => Date.parse(e) - Date.now() > 20 * 864e5) ?? expiries[0];
  const S = res.chain.spot;
  const T = Math.max((Date.parse(expiry) - Date.now()) / (365 * 864e5), 1 / 365);
  const qs = res.chain.quotes.filter((q) => q.expiry === expiry);
  const strikes = [...new Set(qs.map((q) => q.strike))].sort((a, b) => a - b);
  const atmIdx = strikes.reduce((bi, k, i) => (Math.abs(k - S) < Math.abs(strikes[bi] - S) ? i : bi), 0);
  const n = range === 'all' ? strikes.length : +range;
  const shown = strikes.slice(Math.max(0, atmIdx - n), atmIdx + n + 1);
  const by = (type: 'call' | 'put', k: number) => qs.find((q) => q.type === type && q.strike === k);
  const greeks = (q?: OptionQuote) => (q?.iv ? bsGreeks({ S, K: q.strike, T, r, sigma: q.iv, type: q.type }) : undefined);

  const atmC = by('call', strikes[atmIdx]), atmP = by('put', strikes[atmIdx]);
  const straddle = (mid(atmC ?? ({} as OptionQuote)) ?? 0) + (mid(atmP ?? ({} as OptionQuote)) ?? 0);
  const atmIv = atmC?.iv && atmP?.iv ? (atmC.iv + atmP.iv) / 2 : atmC?.iv ?? atmP?.iv;
  const oiC = qs.filter((q) => q.type === 'call').reduce((s, q) => s + (q.openInterest ?? 0), 0);
  const oiP = qs.filter((q) => q.type === 'put').reduce((s, q) => s + (q.openInterest ?? 0), 0);
  const days = Math.round(T * 365);

  const openOV = (q: OptionQuote) => useWorkspace.getState().openFunction('OV', sec, { params: { inputs: { S, K: q.strike, days, iv: q.iv ?? 0.3, type: q.type, market: mid(q) } } });
  const side = (q: OptionQuote | undefined, itm: boolean, flip: boolean) => {
    const g = greeks(q);
    const cells: [string, string][] = q ? [
      [fmtCompact(q.openInterest, 1), 'text-muted'], [fmtCompact(q.volume, 1), 'text-muted'], [isNum(g?.delta) ? g!.delta.toFixed(2) : '—', ''],
      [q.iv ? fmtPct(q.iv, 1) : '—', 'text-sky-300'], [fmtNum(q.last, 2), ''], [fmtNum(q.bid, 2), 'text-down'], [fmtNum(q.ask, 2), 'text-up'],
    ] : Array.from({ length: 7 }, () => ['—', 'text-muted'] as [string, string]);
    return (flip ? [...cells].reverse() : cells).map(([v, cls], i) => (
      <td key={i} className={`px-1 text-right num ${cls} ${itm ? 'bg-accent/5' : ''} ${q ? 'cursor-pointer hover:bg-panel2' : ''}`} onClick={() => q && openOV(q)} title={q ? 'Open in option valuation (OV)' : undefined}>{v}</td>
    ));
  };

  return (
    <div className="p-2 space-y-2">
      <ChainSource symbol={sec.symbol} res={res} />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 border border-line rounded p-2">
        <Stat label="Underlying" value={fmtPrice(S)} sub={sec.symbol} />
        <Stat label="ATM implied vol" info="implied-volatility" value={fmtPct(atmIv, 1)} />
        <Stat label="Historical vol (3m)" info="historical-volatility" value={fmtPct(res.hv, 1)} />
        <Stat label="Expected move" info="straddle" value={`±${fmtPrice(straddle)}`} sub={`±${fmtPct(straddle / S, 1)} by ${expiry}`} />
        <Stat label="Put/Call OI" info="open-interest" value={oiC ? (oiP / oiC).toFixed(2) : '—'} />
      </div>
      <Summary lines={[
        `The market prices ${sec.symbol} to move about ±${fmtPrice(straddle)} (${fmtPct(straddle / S, 1)}) by ${expiry} — that is the cost of the at-the-money straddle.`,
        isNum(atmIv) && isNum(res.hv) ? `Implied volatility (${fmtPct(atmIv, 0)}) is ${atmIv > res.hv * 1.1 ? 'above' : atmIv < res.hv * 0.9 ? 'below' : 'close to'} recent realised volatility (${fmtPct(res.hv, 0)}) — options look ${atmIv > res.hv * 1.1 ? 'expensive relative to recent moves (often before events)' : atmIv < res.hv * 0.9 ? 'cheap relative to recent moves' : 'fairly priced vs recent moves'}.` : '',
        res.mode === 'model' ? 'These are MODEL prices, not market quotes: add a Tradier token in Settings or import a chain file for real quotes.' : '',
      ]} />
      <div className="flex items-center gap-2 text-[11px]">
        <span className="text-muted">Expiry</span>
        <Select value={expiry} onChange={setExp} options={expiries.map((e) => ({ value: e, label: `${e} (${Math.round((Date.parse(e) - Date.now()) / 864e5)}d)` }))} />
        <span className="text-muted">Strikes</span>
        <Select value={range} onChange={setRange} options={[{ value: '6', label: '±6' }, { value: '12', label: '±12' }, { value: '20', label: '±20' }, { value: 'all', label: 'All' }]} />
        <button className="ml-auto text-[10px] text-muted hover:text-accent" onClick={() => downloadCsv(`chain-${sec.symbol}-${expiry}-${stamp()}`, qs.map((q) => ({ ...q, delta: greeks(q)?.delta })))}>⭳ CSV</button>
      </div>
      <div className="overflow-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead className="sticky top-0 bg-panel text-[10px] uppercase text-muted">
            <tr><th colSpan={7} className="text-center text-up border-b border-line">Calls</th><th className="border-b border-line" /><th colSpan={7} className="text-center text-down border-b border-line">Puts</th></tr>
            <tr>
              {['OI', 'Vol', 'Δ', 'IV', 'Last', 'Bid', 'Ask'].map((h) => <th key={'c' + h} className="px-1 text-right font-normal">{h}</th>)}
              <th className="px-2 text-center font-normal text-accent"><span className="inline-flex gap-1 items-center">Strike<Info id="strike" /></span></th>
              {['Ask', 'Bid', 'Last', 'IV', 'Δ', 'Vol', 'OI'].map((h) => <th key={'p' + h} className="px-1 text-right font-normal">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((k, i) => {
              const nextAbove = shown[i + 1] !== undefined && k < S && shown[i + 1] >= S;
              return (
                <tr key={k} className={`border-b border-line/40 ${nextAbove ? 'border-b-2 border-b-accent/70' : ''}`}>
                  {side(by('call', k), k < S, false)}
                  <td className={`px-2 text-center num font-semibold ${Math.abs(k - S) === Math.min(...shown.map((x) => Math.abs(x - S))) ? 'text-accent' : 'text-zinc-100'}`}>{k}</td>
                  {side(by('put', k), k > S, true)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] text-muted">Shaded cells are in the money. The orange line marks the current price. Click any contract to value it in OV.</p>
      <LearnNote title="Reading a chain">Each row is a strike price. A <b>call</b> pays if the stock ends above the strike, a <b>put</b> if below. <b>IV</b> is the volatility the price implies; <b>Δ (delta)</b> is roughly the chance the option finishes in the money and how much it moves per $1 in the stock. Big <b>open interest</b> marks strikes many traders care about.</LearnNote>
    </div>
  );
}
