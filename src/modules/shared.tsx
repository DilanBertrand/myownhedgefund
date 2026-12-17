/** Small helpers shared by several modules. */
import { usePanel } from '../components/PanelContext';
import { Empty, Btn } from '../components/ui';
import { useWorkspace } from '../store/workspace';
import type { Security } from '../lib/data/types';
import type { ReactNode } from 'react';

/** The panel's security, or a sensible default. */
export function useSec(def: Security = { symbol: 'AAPL', kind: 'equity' }): Security {
  const { security } = usePanel();
  return security ?? def;
}

/** Shown when a stock-only function is pointed at a coin, currency or rate. */
export function EquityOnly({ sec, fn }: { sec: Security; fn: string }): ReactNode {
  return (
    <Empty>
      <div className="space-y-2">
        <div>{fn} works on company stocks. <span className="num text-zinc-200">{sec.symbol}</span> is a {sec.kind === 'fx' ? 'currency pair' : sec.kind === 'rate' ? 'interest rate' : sec.kind}.</div>
        <Btn size="xs" onClick={() => useWorkspace.getState().openFunction('GP', sec)}>Open its chart (GP)</Btn>
      </div>
    </Empty>
  );
}

/** Compound annual growth rate between the first and last value. */
export function cagr(first?: number, last?: number, years?: number): number | undefined {
  if (!first || !last || !years || first <= 0 || last <= 0) return undefined;
  return (last / first) ** (1 / years) - 1;
}

export const safeDiv = (a?: number, b?: number) => (a !== undefined && b !== undefined && b !== 0 && Number.isFinite(a) && Number.isFinite(b) ? a / b : undefined);
