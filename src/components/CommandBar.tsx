/**
 * Bloomberg-style command line (Ctrl+K or "/").
 * Type a ticker + yellow key + function ("AAPL US EQUITY GP"), a function alone ("YCRV"),
 * or a plain question ("is this stock expensive?") to get suggestions.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { FUNCTIONS, FN_BY_CODE, suggestFunctions, type FnDef } from '../lib/learn/functions';
import { parseCommand, defaultFunctionFor, displaySecurity } from '../lib/learn/command';
import { searchSecurities } from '../lib/data/market';
import { searchGlossary } from '../lib/learn/glossary';
import type { SearchResult, Security } from '../lib/data/types';
import { useWorkspace } from '../store/workspace';
import { openGlossary } from './learn';

type Item =
  | { type: 'run'; label: string; sub: string; run: (newPanel: boolean) => void }
  | { type: 'fn'; fn: FnDef; sec?: Security; reason?: string }
  | { type: 'sec'; r: SearchResult; fn?: string }
  | { type: 'term'; id: string; label: string; sub: string };

export function CommandBar() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [secResults, setSecResults] = useState<SearchResult[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const ws = useWorkspace;
  const history = useWorkspace((s) => s.history);

  // Global shortcuts: Ctrl/Cmd+K or "/" focus the bar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); inputRef.current?.focus(); inputRef.current?.select(); setOpen(true); }
      else if (e.key === '/' && !typing) { e.preventDefault(); inputRef.current?.focus(); setOpen(true); }
      else if (e.key === 'F1') { e.preventDefault(); ws.getState().openFunction('HELP', undefined, { group: null }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ws]);

  const parsed = useMemo(() => parseCommand(q), [q]);

  // Security search (debounced)
  useEffect(() => {
    const term = q.trim().split(/\s+/)[0] ?? '';
    if (!term || parsed.isQuestion || term.length > 12) { setSecResults([]); return; }
    let alive = true;
    const t = setTimeout(() => { searchSecurities(term).then((r) => { if (alive) setSecResults(r); }); }, 120);
    return () => { alive = false; clearTimeout(t); };
  }, [q, parsed.isQuestion]);

  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    const Q = q.trim().toUpperCase();
    if (!Q) {
      history.slice(0, 6).forEach((h) => out.push({ type: 'run', label: h, sub: 'Recent command', run: (np) => execute(h, np) }));
      FUNCTIONS.filter((f) => ['GP', 'DES', 'FA', 'YCRV', 'CRYPTO', 'PORT', 'EQS', 'OSA', 'HELP'].includes(f.code)).forEach((fn) => out.push({ type: 'fn', fn }));
      return out;
    }
    if (parsed.isQuestion) {
      suggestFunctions(q, 6).forEach(({ fn }) => out.push({ type: 'fn', fn, reason: 'Suggested for your question' }));
      searchGlossary(q.replace(/\b(what|is|a|an|the|does|mean|means|how|do|i)\b/gi, ' ')).slice(0, 4).forEach((t) => out.push({ type: 'term', id: t.id, label: t.term, sub: t.what }));
      return out;
    }
    if (parsed.security || parsed.fn) {
      const fn = parsed.fn ?? (parsed.security ? defaultFunctionFor(parsed.security.kind) : undefined);
      const label = [parsed.security ? displaySecurity(parsed.security) : null, fn].filter(Boolean).join(' ');
      const def = fn ? FN_BY_CODE[fn] : undefined;
      out.push({ type: 'run', label, sub: def ? `${def.name} — ${def.desc}` : 'Load security', run: (np) => execute(q, np) });
    }
    // Function code completions (last token)
    const last = Q.split(/\s+/).pop() ?? '';
    FUNCTIONS.filter((f) => f.code.startsWith(last) && f.code !== parsed.fn).slice(0, 6).forEach((fn) => out.push({ type: 'fn', fn, sec: parsed.security }));
    // Security completions
    if (!parsed.fn || !parsed.security) secResults.slice(0, 8).forEach((r) => out.push({ type: 'sec', r, fn: parsed.fn }));
    // Keyword suggestions for single words like "bonds"
    if (out.length < 4) suggestFunctions(q, 4).forEach(({ fn }) => { if (!out.some((o) => o.type === 'fn' && o.fn.code === fn.code)) out.push({ type: 'fn', fn, reason: 'Related' }); });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, parsed, secResults, history]);

  useEffect(() => setIdx(0), [q]);

  function execute(text: string, newPanel = false) {
    const p = parseCommand(text);
    const s = ws.getState();
    if (p.security && !p.fn) {
      // Load the security into the focused group; if no linked panel shows a suitable function, open the default one.
      s.loadSecurity(p.security);
      const focused = s.panels.find((x) => x.id === s.focusedId);
      if (!focused || !FN_BY_CODE[focused.fn]?.usesSecurity || !(FN_BY_CODE[focused.fn].kinds ?? []).includes(p.security.kind as 'equity')) {
        s.openFunction(defaultFunctionFor(p.security.kind), p.security, { newPanel });
      }
    } else if (p.fn) {
      s.openFunction(p.fn, p.security, { newPanel, replace: false });
    } else return;
    s.pushHistory(text.trim().toUpperCase());
    setQ(''); setOpen(false); inputRef.current?.blur();
  }

  function choose(it: Item, newPanel: boolean) {
    const s = ws.getState();
    if (it.type === 'run') it.run(newPanel);
    else if (it.type === 'fn') { s.openFunction(it.fn.code, it.sec ?? parsed.security, { newPanel }); s.pushHistory([parsed.security?.symbol, it.fn.code].filter(Boolean).join(' ')); }
    else if (it.type === 'sec') {
      const sec: Security = { symbol: it.r.symbol, kind: it.r.kind, name: it.r.name };
      if (it.fn) s.openFunction(it.fn, sec, { newPanel });
      else { setQ(`${it.r.symbol} ${it.r.kind === 'crypto' ? 'CRYPTO' : it.r.kind === 'fx' ? 'CURNCY' : it.r.kind === 'rate' ? 'GOVT' : 'US EQUITY'} `); inputRef.current?.focus(); return; }
    } else if (it.type === 'term') openGlossary(it.id);
    setQ(''); setOpen(false); inputRef.current?.blur();
  }

  return (
    <div className="relative flex-1 max-w-[640px] min-w-0 order-last basis-full sm:order-none sm:basis-auto">
      <div className={clsx('flex items-center gap-1.5 bg-ink border rounded px-2 h-[26px]', open ? 'border-accent/70' : 'border-line')}>
        <span className="text-accent num text-[11px] shrink-0">&gt;</span>
        <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, items.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); const it = items[idx]; if (it) choose(it, e.shiftKey); else execute(q, e.shiftKey); }
            else if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
            else if (e.key === 'Tab' && items[idx]?.type === 'sec') { e.preventDefault(); choose(items[idx], false); }
          }}
          placeholder="Command or question…  e.g. AAPL US EQUITY GP · BTC CRYPTO · US10Y · YCRV · “is this stock expensive?”"
          aria-label="Command bar" spellCheck={false} autoComplete="off"
          className="flex-1 min-w-0 bg-transparent outline-none text-[12px] num placeholder:text-zinc-600 placeholder:font-sans" />
        <kbd className="hidden md:inline text-[9px] text-zinc-500 border border-line rounded px-1">Ctrl K</kbd>
      </div>
      {open && items.length > 0 && (
        <div className="absolute left-0 right-0 top-[30px] z-[800] rounded border border-zinc-600 bg-[#0d1218] shadow-2xl max-h-[60vh] overflow-auto" role="listbox">
          {parsed.isQuestion && <div className="px-2 py-1 text-[10px] text-sky-300 border-b border-line">Looks like a question — these screens can help:</div>}
          {items.map((it, i) => (
            <button key={i} role="option" aria-selected={i === idx} onMouseDown={(e) => { e.preventDefault(); choose(it, e.shiftKey); }} onMouseEnter={() => setIdx(i)}
              className={clsx('w-full text-left px-2 py-1 flex items-baseline gap-2 border-b border-line/40', i === idx && 'bg-accent/10')}>
              {it.type === 'run' && <><span className="num text-accent shrink-0">↵ {it.label}</span><span className="text-[11px] text-muted truncate">{it.sub}</span></>}
              {it.type === 'fn' && <><span className="num text-accent w-14 shrink-0">{it.fn.code}</span><span className="text-zinc-200 shrink-0">{it.fn.name}</span><span className="text-[11px] text-muted truncate">{it.reason ? `${it.reason} · ` : ''}{it.fn.desc}</span></>}
              {it.type === 'sec' && <><span className="num text-zinc-100 w-20 shrink-0">{it.r.symbol}</span><span className="text-[10px] uppercase text-sky-400 w-12 shrink-0">{it.r.kind}</span><span className="text-[11px] text-muted truncate">{it.r.name}{it.r.exchange ? ` · ${it.r.exchange}` : ''}</span></>}
              {it.type === 'term' && <><span className="text-[10px] uppercase text-emerald-400 w-14 shrink-0">Glossary</span><span className="text-zinc-200 shrink-0">{it.label}</span><span className="text-[11px] text-muted truncate">{it.sub}</span></>}
            </button>
          ))}
          <div className="px-2 py-1 text-[10px] text-zinc-500 flex gap-3"><span>↵ open</span><span>⇧↵ new panel</span><span>↑↓ select</span><span>Tab complete ticker</span><span>F1 help</span></div>
        </div>
      )}
    </div>
  );
}
