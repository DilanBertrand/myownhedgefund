/** Shared header for option screens: where the chain came from, and import/clear controls. */
import { useRef, useState } from 'react';
import { Btn, Badge } from '../../components/ui';
import { SourceBadge } from '../../components/data';
import { downloadCsv } from '../../lib/export';
import { parseChainFile, setImported, clearImported, type ChainResult } from './chain';

export function ChainSource({ symbol, res }: { symbol: string; res: ChainResult }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const onFile = async (f?: File) => {
    if (!f) return;
    try { setImported(parseChainFile(await f.text(), f.name, symbol, res.spot ?? 0)); setErr(''); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <div className="flex items-center gap-2 flex-wrap text-[11px]" data-no-export="true">
      {res.mode === 'model' && <Badge tone="demo" title="No real option quotes: prices are modelled">MODEL</Badge>}
      {res.mode === 'import' && <Badge tone="info">IMPORTED</Badge>}
      {res.meta && <SourceBadge meta={res.meta} />}
      <span className="ml-auto flex gap-1 items-center">
        <input ref={ref} type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <Btn size="xs" onClick={() => ref.current?.click()} title="Columns: type, strike, expiry, bid, ask, last, volume, openInterest, iv">Import CSV/JSON</Btn>
        <Btn size="xs" variant="ghost" onClick={() => downloadCsv('option-chain-template', [
          { type: 'call', strike: 100, expiry: '2026-12-18', bid: 6.1, ask: 6.3, last: 6.2, volume: 1200, openInterest: 5400, iv: 0.24 },
          { type: 'put', strike: 100, expiry: '2026-12-18', bid: 4.9, ask: 5.1, last: 5.0, volume: 900, openInterest: 4100, iv: 0.26 },
        ])}>Template</Btn>
        {res.mode === 'import' && <Btn size="xs" variant="ghost" onClick={() => clearImported(symbol)}>Clear import</Btn>}
      </span>
      {err && <div className="w-full text-slate-300">{err}</div>}
    </div>
  );
}
