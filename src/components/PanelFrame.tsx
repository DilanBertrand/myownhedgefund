/** The frame around every module: header with link colour, ticker, explain, export, maximise, close. */
import { Suspense, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { useWorkspace, usePanelSecurity, GROUPS, type PanelState, type GroupId } from '../store/workspace';
import { FN_BY_CODE } from '../lib/learn/functions';
import { MODULES } from '../modules/registry';
import { ErrorBoundary } from './ErrorBoundary';
import { PanelContext, type CsvSource } from './PanelContext';
import { ExplainButton } from './learn';
import { Skeleton } from './data';
import { Popover } from './Popover';
import { downloadCsv, downloadPng, stamp } from '../lib/export';
import { parseCommand, displaySecurity } from '../lib/learn/command';
import type { Security } from '../lib/data/types';

function GroupDot({ panel }: { panel: PanelState }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const setGroup = useWorkspace((s) => s.setGroup);
  const g = GROUPS.find((x) => x.id === panel.group);
  return (
    <>
      <button ref={ref} onClick={(e) => { e.stopPropagation(); setOpen(!open); }} title={g ? `Linked to the ${g.label} group — panels with the same colour follow the same ticker` : 'Not linked to a group'}
        className="w-3 h-3 rounded-sm border shrink-0" style={{ background: g?.color ?? 'transparent', borderColor: g?.color ?? '#4b5a6a' }} />
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={210}>
        <div className="p-2 space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-muted px-1">Security group (link)</div>
          {GROUPS.map((x) => (
            <button key={x.id} onClick={() => { setGroup(panel.id, x.id as GroupId); setOpen(false); }} className={clsx('w-full flex items-center gap-2 px-1 py-0.5 rounded hover:bg-panel2', panel.group === x.id && 'bg-panel2')}>
              <span className="w-3 h-3 rounded-sm" style={{ background: x.color }} />{x.label}
            </button>
          ))}
          <button onClick={() => { setGroup(panel.id, null); setOpen(false); }} className="w-full flex items-center gap-2 px-1 py-0.5 rounded hover:bg-panel2">
            <span className="w-3 h-3 rounded-sm border border-zinc-500" />Unlinked
          </button>
          <p className="text-[10px] text-muted px-1 pt-1">Panels sharing a colour switch ticker together, like Bloomberg security groups.</p>
        </div>
      </Popover>
    </>
  );
}

function TickerField({ panel, security }: { panel: PanelState; security?: Security }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');
  const setPanelSecurity = useWorkspace((s) => s.setPanelSecurity);
  if (!FN_BY_CODE[panel.fn]?.usesSecurity) return null;
  if (editing) {
    return (
      <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} placeholder="Ticker…" onMouseDown={(e) => e.stopPropagation()}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { const p = parseCommand(val); if (p.security) setPanelSecurity(panel.id, p.security); setEditing(false); }
          if (e.key === 'Escape') setEditing(false);
        }}
        className="w-28 bg-ink border border-accent/60 rounded px-1 text-[11px] num uppercase outline-none" />
    );
  }
  return (
    <button onMouseDown={(e) => e.stopPropagation()} onClick={() => { setVal(''); setEditing(true); }} title="Change ticker for this panel (and its group)"
      className="num text-[11px] text-zinc-100 hover:text-accent truncate max-w-40">{security ? displaySecurity(security) : 'set ticker'}</button>
  );
}

export function PanelFrame({ panel }: { panel: PanelState }) {
  const focusedId = useWorkspace((s) => s.focusedId);
  const maximizedId = useWorkspace((s) => s.maximizedId);
  const { focus, closePanel, toggleMax, setParams, setPanelSecurity } = useWorkspace.getState();
  const security = usePanelSecurity(panel);
  const def = FN_BY_CODE[panel.fn];
  const Module = MODULES[panel.fn];
  const bodyRef = useRef<HTMLDivElement>(null);
  const csv = useRef(new Map<string, CsvSource>());
  const [, force] = useState(0);
  const registerCsv = useCallback((k: string, src: CsvSource | null) => {
    const had = csv.current.has(k);
    if (src) csv.current.set(k, src); else csv.current.delete(k);
    if (had !== !!src) force((x) => x + 1);
  }, []);
  const ctx = useMemo(() => ({
    panel, security,
    setSecurity: (s: Security) => setPanelSecurity(panel.id, s),
    params: panel.params ?? {},
    setParams: (patch: Record<string, unknown>) => setParams(panel.id, patch),
    registerCsv,
  }), [panel, security, setPanelSecurity, setParams, registerCsv]);
  const focused = focusedId === panel.id;
  const group = GROUPS.find((g) => g.id === panel.group);
  const label = `${panel.fn}${security && def?.usesSecurity ? `-${security.symbol}` : ''}`;

  return (
    <div onMouseDown={() => focus(panel.id)} className={clsx('h-full flex flex-col bg-panel rounded-[3px] border overflow-hidden', focused ? 'border-zinc-500' : 'border-line')}
      style={group ? { boxShadow: `inset 0 2px 0 ${group.color}` } : undefined}>
      <div className={clsx('panel-drag flex items-center gap-1.5 px-1.5 h-[24px] shrink-0 border-b border-line cursor-move select-none', focused ? 'bg-[#141c25]' : 'bg-[#0f151c]')}>
        <GroupDot panel={panel} />
        <span className="num text-[11px] font-bold text-accent">{panel.fn}</span>
        <span className="text-[11px] text-zinc-400 truncate hidden sm:inline">{def?.name}</span>
        <span className="text-zinc-700">|</span>
        <TickerField panel={panel} security={security} />
        <div className="ml-auto flex items-center gap-1.5" onMouseDown={(e) => e.stopPropagation()}>
          <ExplainButton code={panel.fn} />
          {csv.current.size > 0 && (
            <button className="text-[10px] text-muted hover:text-accent" title="Export table(s) as CSV"
              onClick={() => csv.current.forEach((s) => downloadCsv(`${label}-${s.name}-${stamp()}`, s.rows(), s.columns))}>CSV</button>
          )}
          <button className="text-[10px] text-muted hover:text-accent" title="Export panel as PNG image" onClick={() => downloadPng(`${label}-${stamp()}`, bodyRef.current)}>PNG</button>
          <button className="text-muted hover:text-white text-[12px] leading-none" title={maximizedId === panel.id ? 'Restore' : 'Maximise'} onClick={() => toggleMax(panel.id)}>{maximizedId === panel.id ? '❐' : '□'}</button>
          <button className="text-muted hover:text-slate-400 text-[14px] leading-none" title="Close panel" onClick={() => closePanel(panel.id)}>×</button>
        </div>
      </div>
      <div ref={bodyRef} className="flex-1 min-h-0 overflow-auto bg-panel">
        <PanelContext.Provider value={ctx}>
          <ErrorBoundary label={panel.fn} key={`${panel.fn}-${security?.symbol ?? ''}`}>
            <Suspense fallback={<Skeleton rows={8} />}>
              {Module ? <Module /> : <Unknown code={panel.fn} />}
            </Suspense>
          </ErrorBoundary>
        </PanelContext.Provider>
      </div>
    </div>
  );
}

function Unknown({ code }: { code: string }): ReactNode {
  return <div className="p-3 text-muted">Unknown function “{code}”. Type HELP for the list.</div>;
}
