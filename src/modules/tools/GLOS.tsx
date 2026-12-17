/** GLOS — searchable glossary of every term in the app. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { GLOSSARY, TERM_BY_ID, searchGlossary } from '../../lib/learn/glossary';
import { usePanel } from '../../components/PanelContext';

export default function GLOS() {
  const { params, setParams } = usePanel();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('All');
  const selected = (params.term as string | undefined) ?? GLOSSARY[0].id;
  const detailRef = useRef<HTMLDivElement>(null);
  const cats = useMemo(() => ['All', ...Array.from(new Set(GLOSSARY.map((t) => t.category)))], []);
  const list = useMemo(() => searchGlossary(q).filter((t) => cat === 'All' || t.category === cat), [q, cat]);
  const term = TERM_BY_ID[selected] ?? list[0];
  useEffect(() => { detailRef.current?.scrollTo({ top: 0 }); }, [selected]);

  return (
    <div className="h-full flex flex-col">
      <div className="flex gap-1.5 p-1.5 border-b border-line flex-wrap">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${GLOSSARY.length} terms…`} className="flex-1 min-w-32 bg-ink border border-line rounded px-1.5 py-0.5 text-[12px]" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="bg-ink border border-line rounded px-1 text-[11px]">{cats.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(130px,38%)_1fr]">
        <ul className="overflow-auto border-r border-line">
          {list.map((t) => (
            <li key={t.id}>
              <button onClick={() => setParams({ term: t.id })} className={clsx('w-full text-left px-2 py-0.5 text-[11px] hover:bg-panel2 truncate', t.id === term?.id ? 'bg-accent/10 text-accent' : 'text-zinc-300')}>{t.term}</button>
            </li>
          ))}
          {!list.length && <li className="p-2 text-muted text-[11px]">No match.</li>}
        </ul>
        {term && (
          <div ref={detailRef} className="overflow-auto p-3 space-y-3 text-[12px] leading-relaxed">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted">{term.category}</div>
              <h2 className="text-[16px] text-accent font-semibold">{term.term}</h2>
            </div>
            <p className="text-zinc-100">{term.what}</p>
            <div><div className="text-[10px] uppercase tracking-wider text-emerald-400 mb-0.5">How to read it</div><p>{term.read}</p></div>
            <div><div className="text-[10px] uppercase tracking-wider text-sky-400 mb-0.5">Example</div><p className="text-zinc-300">{term.example}</p></div>
            {term.related.length > 0 && (
              <div><div className="text-[10px] uppercase tracking-wider text-muted mb-1">Related</div>
                <div className="flex flex-wrap gap-1">{term.related.map((r) => TERM_BY_ID[r] && <button key={r} onClick={() => setParams({ term: r })} className="px-1.5 py-0.5 rounded border border-line text-[11px] hover:border-accent hover:text-accent">{TERM_BY_ID[r].term}</button>)}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
