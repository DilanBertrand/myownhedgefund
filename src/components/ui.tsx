/** Small, reusable UI primitives in the terminal style. */
import { clsx } from 'clsx';
import { forwardRef, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from 'react';
import { Info } from './learn';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' | 'danger'; size?: 'xs' | 'sm' };
export const Btn = forwardRef<HTMLButtonElement, BtnProps>(function Btn({ className, variant = 'default', size = 'sm', ...p }, ref) {
  return (
    <button
      ref={ref}
      {...p}
      className={clsx(
        'inline-flex items-center gap-1 rounded border transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'xs' ? 'px-1.5 py-0 text-[10px] leading-4' : 'px-2 py-0.5 text-[11px]',
        variant === 'primary' && 'border-accent/60 bg-accent/15 text-accent hover:bg-accent/25',
        variant === 'default' && 'border-line bg-panel2 text-zinc-300 hover:border-zinc-500 hover:text-white',
        variant === 'ghost' && 'border-transparent text-muted hover:text-white',
        variant === 'danger' && 'border-red-900 text-red-300 hover:bg-red-950',
        className,
      )}
    />
  );
});

export function Tabs<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; className?: string }) {
  return (
    <div className={clsx('inline-flex rounded border border-line overflow-hidden', className)} role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} title={o.title} onClick={() => onChange(o.value)}
          className={clsx('px-2 py-0.5 text-[11px] border-r border-line last:border-r-0', value === o.value ? 'bg-accent/20 text-accent' : 'text-muted hover:text-white hover:bg-panel2')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, info, children, className, hint }: { label: ReactNode; info?: string; children: ReactNode; className?: string; hint?: ReactNode }) {
  return (
    <label className={clsx('flex flex-col gap-0.5', className)}>
      <span className="text-[10px] uppercase tracking-wide text-muted flex items-center gap-1">{label}{info && <Info id={info} />}</span>
      {children}
      {hint && <span className="text-[10px] text-muted">{hint}</span>}
    </label>
  );
}

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={clsx('bg-ink border border-line rounded px-1.5 py-0.5 text-[12px] outline-none focus:border-accent/70 num', className)} />;
}

/** Numeric input that edits a number, optionally shown as a percentage. */
export function NumInput({ value, onChange, pct = false, step, min, max, className, digits }: { value: number; onChange: (v: number) => void; pct?: boolean; step?: number; min?: number; max?: number; className?: string; digits?: number }) {
  const shown = pct ? +(value * 100).toFixed(digits ?? 4) : +value.toFixed(digits ?? 6);
  return (
    <div className="relative">
      <Input type="number" value={Number.isFinite(shown) ? shown : ''} step={step ?? (pct ? 0.1 : 1)} min={min} max={max}
        onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) onChange(pct ? v / 100 : v); }}
        className={clsx('w-full', pct && 'pr-5', className)} />
      {pct && <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted text-[10px] pointer-events-none">%</span>}
    </div>
  );
}

export function Select<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} className={clsx('bg-ink border border-line rounded px-1 py-0.5 text-[11px] outline-none focus:border-accent/70', className)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300">
      <span className={clsx('relative inline-block w-7 h-3.5 rounded-full transition-colors', checked ? 'bg-accent/80' : 'bg-zinc-700')}>
        <span className={clsx('absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-all', checked ? 'left-4' : 'left-0.5')} />
      </span>
      {label}
    </button>
  );
}

export function Section({ title, info, right, children, className }: { title?: ReactNode; info?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('border border-line rounded bg-panel/60', className)}>
      {(title || right) && (
        <div className="flex items-center justify-between px-2 py-1 border-b border-line">
          <h3 className="text-[10px] uppercase tracking-wider text-accent/90 font-semibold flex items-center gap-1">{title}{info && <Info id={info} />}</h3>
          {right}
        </div>
      )}
      <div className="p-2">{children}</div>
    </section>
  );
}

/** Label + value pair with optional glossary tooltip, used in dense stat grids. */
export function Stat({ label, value, info, sub, className, valueClass }: { label: ReactNode; value: ReactNode; info?: string; sub?: ReactNode; className?: string; valueClass?: string }) {
  return (
    <div className={clsx('flex flex-col min-w-0', className)}>
      <span className="text-[10px] uppercase tracking-wide text-muted flex items-center gap-1 truncate">{label}{info && <Info id={info} />}</span>
      <span className={clsx('num text-[13px] text-zinc-100 truncate', valueClass)}>{value}</span>
      {sub && <span className="text-[10px] text-muted truncate">{sub}</span>}
    </div>
  );
}

export function Badge({ children, tone = 'default', title }: { children: ReactNode; tone?: 'default' | 'demo' | 'warn' | 'ok' | 'info'; title?: string }) {
  return (
    <span title={title} className={clsx('inline-flex items-center px-1 rounded text-[9px] font-bold uppercase tracking-wider border leading-[14px]',
      tone === 'demo' && 'bg-fuchsia-600/25 text-fuchsia-200 border-fuchsia-500/60',
      tone === 'warn' && 'bg-amber-600/20 text-amber-200 border-amber-600/50',
      tone === 'ok' && 'bg-emerald-600/15 text-emerald-300 border-emerald-700/60',
      tone === 'info' && 'bg-sky-600/15 text-sky-300 border-sky-700/60',
      tone === 'default' && 'bg-panel2 text-muted border-line')}>
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-muted text-[11px] p-3 text-center">{children}</div>;
}
