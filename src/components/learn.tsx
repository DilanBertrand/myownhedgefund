/**
 * The teaching layer: "?" tooltips linked to the glossary, Learn-mode notes,
 * plain-English summaries, step-by-step formulas and "Explain this screen".
 */
import { useRef, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { TERM_BY_ID } from '../lib/learn/glossary';
import { FN_BY_CODE } from '../lib/learn/functions';
import { useSettings } from '../store/settings';
import { useWorkspace } from '../store/workspace';
import { Popover, Modal } from './Popover';
import type { CalcStep } from '../lib/quant/types';

export function openGlossary(id?: string) {
  useWorkspace.getState().openFunction('GLOS', undefined, { params: { term: id }, group: null });
}

/** A small "?" that explains a glossary term: what it is, how to read it, an example. */
export function Info({ id, className }: { id: string; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const term = TERM_BY_ID[id];
  if (!term) return null;
  return (
    <>
      <button ref={ref} type="button" aria-label={`What is ${term.term}?`} data-no-export="true"
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); setOpen((o) => !o); }}
        className={clsx('inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-zinc-600 text-[9px] leading-none text-zinc-400 hover:text-accent hover:border-accent normal-case tracking-normal font-normal shrink-0', className)}>?</button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={320}>
        <div className="p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="font-semibold text-accent">{term.term}</div>
            <span className="text-[9px] uppercase tracking-wider text-muted">{term.category}</span>
          </div>
          <p>{term.what}</p>
          <div><span className="text-[10px] uppercase text-emerald-400/80 tracking-wide">How to read it · </span>{term.read}</div>
          <div className="text-zinc-400"><span className="text-[10px] uppercase text-sky-400/80 tracking-wide">Example · </span>{term.example}</div>
          <button className="text-[11px] text-accent hover:underline" onClick={() => { setOpen(false); openGlossary(id); }}>Open in glossary →</button>
        </div>
      </Popover>
    </>
  );
}

/** Label text with a "?" next to it. */
export function TermLabel({ id, children, className }: { id: string; children?: ReactNode; className?: string }) {
  const term = TERM_BY_ID[id];
  return <span className={clsx('inline-flex items-center gap-1', className)}>{children ?? term?.term ?? id}<Info id={id} /></span>;
}

/** Extra explanation that only appears when Learn mode is on. */
export function LearnNote({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  const learn = useSettings((s) => s.learnMode);
  if (!learn) return null;
  return (
    <div className={clsx('border-l-2 border-sky-500/70 bg-sky-950/30 px-2 py-1 text-[11px] text-sky-100/90 rounded-r', className)}>
      {title && <div className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold mb-0.5">{title}</div>}
      {children}
    </div>
  );
}

/** Plain-English summary generated from the data, shown at the top of key screens. */
export function Summary({ lines, className }: { lines: (string | ReactNode)[]; className?: string }) {
  const items = lines.filter(Boolean);
  if (!items.length) return null;
  return (
    <div className={clsx('border border-accent/25 bg-accent/5 rounded px-2.5 py-1.5 text-[12px] text-zinc-200 space-y-0.5', className)}>
      <div className="text-[9px] uppercase tracking-widest text-accent/80 font-semibold">In plain English</div>
      {items.map((l, i) => <p key={i}>{l}</p>)}
    </div>
  );
}

/** "Show the math": a formula, the numbers plugged in, and the result for each step. */
export function Steps({ steps, title = 'How this is calculated', defaultOpen }: { steps: CalcStep[]; title?: string; defaultOpen?: boolean }) {
  const learn = useSettings((s) => s.learnMode);
  const [open, setOpen] = useState<boolean | null>(null);
  const isOpen = open ?? defaultOpen ?? learn;
  return (
    <div className="border border-line rounded">
      <button onClick={() => setOpen(!isOpen)} className="w-full flex items-center justify-between px-2 py-1 text-[10px] uppercase tracking-wider text-emerald-300/90 hover:bg-panel2">
        <span>∑ {title}</span><span>{isOpen ? '▾' : '▸'}</span>
      </button>
      {isOpen && (
        <ol className="divide-y divide-line/60">
          {steps.map((s, i) => (
            <li key={i} className="px-2 py-1.5 grid grid-cols-[auto_1fr_auto] gap-x-2 items-baseline">
              <span className="text-muted num text-[10px]">{i + 1}.</span>
              <div className="min-w-0">
                <div className="text-zinc-200">{s.label}</div>
                {s.formula && <div className="num text-[11px] text-sky-300/90 break-words">{s.formula}</div>}
                {s.substituted && <div className="num text-[11px] text-zinc-400 break-words">= {s.substituted}</div>}
                {s.explain && <div className="text-[11px] text-zinc-400 mt-0.5">{s.explain}</div>}
              </div>
              <span className="num text-accent text-right">{s.value}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** "Explain this screen" — what it's for, how pros use it, what to look at first. */
export function ExplainButton({ code, extra }: { code: string; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const fn = FN_BY_CODE[code];
  if (!fn) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} title="Explain this screen" data-no-export="true"
        className="text-[10px] px-1.5 rounded border border-sky-700/60 text-sky-300 hover:bg-sky-900/40">Explain</button>
      <Modal open={open} onClose={() => setOpen(false)} title={<span><span className="num">{fn.code}</span> — {fn.name}</span>}>
        <div className="space-y-3 text-[13px] leading-relaxed">
          <p className="text-zinc-300">{fn.desc}</p>
          <div><h4 className="text-[10px] uppercase tracking-wider text-accent mb-1">What this screen is for</h4><p>{fn.explain.purpose}</p></div>
          <div><h4 className="text-[10px] uppercase tracking-wider text-accent mb-1">How professionals use it</h4><p>{fn.explain.howProsUse}</p></div>
          <div><h4 className="text-[10px] uppercase tracking-wider text-accent mb-1">What to look at first</h4>
            <ol className="list-decimal pl-5 space-y-0.5">{fn.explain.lookFirst.map((l, i) => <li key={i}>{l}</li>)}</ol></div>
          {extra}
          <p className="text-[11px] text-muted">Tip: hover or click any <span className="inline-flex w-3.5 h-3.5 rounded-full border border-zinc-600 text-[9px] items-center justify-center">?</span> for a definition. Toggle <b>Learn mode</b> in the top bar for inline explanations.</p>
        </div>
      </Modal>
    </>
  );
}
