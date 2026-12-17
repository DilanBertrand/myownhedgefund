/** Big friendly search box: type a company name or ticker, pick a result. */
import { useEffect, useState } from 'react';
import { searchSecurities } from '../../lib/data/market';
import type { SearchResult } from '../../lib/data/types';
import { useNav } from '../../store/nav';

export function StockSearch({ autoFocus }: { autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const openStock = useNav((s) => s.open);
  useEffect(() => {
    if (!q.trim()) { setRes([]); return; }
    let alive = true;
    const t = setTimeout(() => { searchSecurities(q).then((r) => { if (alive) setRes(r); }).catch(() => {}); }, 150);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const pick = (r: { symbol: string; name?: string; kind: SearchResult['kind'] }) => { openStock({ symbol: r.symbol, kind: r.kind, name: r.name }); setQ(''); setOpen(false); };
  return (
    <div className="relative">
      <input value={q} autoFocus={autoFocus} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) pick(res[0] ?? { symbol: q.trim().toUpperCase(), kind: 'equity' }); }}
        placeholder="Look up any company or coin — try “Apple”, “TSLA” or “Bitcoin”"
        className="w-full bg-ink border border-line focus:border-accent/70 rounded-lg px-4 py-3 text-[15px] outline-none placeholder:text-zinc-500" />
      {open && res.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1 bg-panel border border-line rounded-lg shadow-xl overflow-hidden">
          {res.slice(0, 8).map((r) => (
            <li key={r.kind + r.symbol}>
              <button onMouseDown={() => pick(r)} className="w-full text-left px-4 py-2 hover:bg-panel2 flex items-baseline gap-3">
                <span className="num text-accent w-16 shrink-0">{r.symbol}</span>
                <span className="text-zinc-200 truncate">{r.name}</span>
                <span className="ml-auto text-[10px] text-muted uppercase">{r.kind}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
