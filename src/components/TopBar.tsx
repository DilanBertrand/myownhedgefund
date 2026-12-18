import { useEffect, useRef, useState } from 'react';
import { CommandBar } from './CommandBar';
import { useSettings } from '../store/settings';
import { useWorkspace, PRESETS } from '../store/workspace';
import { Toggle, Btn } from './ui';
import { Popover } from './Popover';
import { useNav } from '../store/nav';
import { OfflineButton } from './OfflineCard';

/** US equity market session in New York time (ignores holidays). */
function marketStatus(now: Date) {
  const ny = new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const d = ny.getDay(), m = ny.getHours() * 60 + ny.getMinutes();
  if (d === 0 || d === 6) return { label: 'US MKT CLOSED', color: 'text-zinc-500' };
  if (m >= 570 && m < 960) return { label: 'US MKT OPEN', color: 'text-up' };
  if (m >= 240 && m < 570) return { label: 'PRE-MARKET', color: 'text-sky-300' };
  if (m >= 960 && m < 1200) return { label: 'AFTER-HOURS', color: 'text-sky-300' };
  return { label: 'US MKT CLOSED', color: 'text-zinc-500' };
}

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const st = marketStatus(now);
  const ny = now.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false });
  return (
    <div className="hidden lg:flex flex-col items-end leading-tight" title="Hours are approximate and ignore exchange holidays">
      <span className="num text-[11px] text-zinc-300">NY {ny}</span>
      <span className={`text-[9px] font-semibold ${st.color}`}>{st.label}</span>
    </div>
  );
}

function LayoutsMenu() {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const saved = useWorkspace((s) => s.saved);
  const { resetLayout, saveLayout, loadLayout, deleteLayout } = useWorkspace.getState();
  return (
    <>
      <Btn ref={ref} onClick={() => setOpen(!open)} title="Layouts" className="max-sm:!hidden">Layouts ▾</Btn>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={260}>
        <div className="p-2 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-muted">Preset workspaces</div>
          {Object.entries(PRESETS).map(([k, p]) => (
            <button key={k} className="block w-full text-left px-1 py-0.5 rounded hover:bg-panel2" onClick={() => { resetLayout(k); setOpen(false); }}>{p.name}</button>
          ))}
          <div className="text-[10px] uppercase tracking-wider text-muted pt-1 border-t border-line">My layouts</div>
          {!saved.length && <div className="text-[11px] text-muted px-1">None saved yet.</div>}
          {saved.map((l) => (
            <div key={l.name} className="flex items-center justify-between px-1">
              <button className="hover:text-accent" onClick={() => { loadLayout(l.name); setOpen(false); }}>{l.name}</button>
              <button className="text-muted hover:text-slate-400" onClick={() => deleteLayout(l.name)} title="Delete">×</button>
            </div>
          ))}
          <div className="flex gap-1">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Save current as…" className="flex-1 min-w-0 bg-ink border border-line rounded px-1 text-[11px]" />
            <Btn variant="primary" disabled={!name.trim()} onClick={() => { saveLayout(name.trim()); setName(''); }}>Save</Btn>
          </div>
        </div>
      </Popover>
    </>
  );
}

export function TopBar() {
  const learn = useSettings((s) => s.learnMode);
  const toggleLearn = useSettings((s) => s.toggleLearn);
  const view = useSettings((s) => s.view);
  const setView = (v: 'home' | 'pro') => { useSettings.getState().set({ view: v }); if (v === 'home') useNav.getState().close(); };
  const open = (fn: string) => useWorkspace.getState().openFunction(fn, undefined, { group: null });
  return (
    <header className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1 px-2 py-1 sm:py-0 sm:h-[34px] border-b border-line bg-[#0a0e13]">
      <div className="flex items-center gap-1.5 shrink-0" title="Terminal">
        <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="4" fill="#111821" /><path d="M6 22l6-7 5 4 9-11" stroke="#4da3ff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <button onClick={() => setView('home')} className="font-bold tracking-[0.2em] text-accent text-[12px] hidden sm:inline" title="Home">TERMINAL</button>
      </div>
      <CommandBar />
      <div className="flex items-center gap-2 ml-auto shrink-0">
        <span title="Learn mode shows extra explanations inline. Turn off for the clean pro view."><Toggle checked={learn} onChange={toggleLearn} label={<span className={learn ? 'text-sky-300' : 'text-muted'}>Learn</span>} /></span>
        <Btn onClick={() => setView(view === 'home' ? 'pro' : 'home')} title="Switch between the simple home page and the multi-window pro workspace">{view === 'home' ? 'Pro view' : '← Home'}</Btn>
        {view === 'pro' && <LayoutsMenu />}
        <Btn onClick={() => open('W')} className="max-md:!hidden" title="Watchlist">Watch</Btn>
        <Btn onClick={() => open('GLOS')} className="max-md:!hidden" title="Glossary (GLOS)">Glossary</Btn>
        <Btn onClick={() => open('HELP')} title="Help (F1)">Help</Btn>
        <OfflineButton />
        <Btn onClick={() => open('SET')} variant="primary" title="Settings & API keys (SET)">Keys</Btn>
        <Clock />
      </div>
    </header>
  );
}
