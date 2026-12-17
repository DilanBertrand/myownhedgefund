/** Context giving each module access to its panel: ticker, params, exports. */
import { createContext, useContext } from 'react';
import type { PanelState } from '../store/workspace';
import type { Security } from '../lib/data/types';

export interface CsvSource { name: string; rows: () => Record<string, unknown>[]; columns?: string[] }

export interface PanelCtx {
  panel: PanelState;
  security?: Security;
  setSecurity: (s: Security) => void;
  params: Record<string, unknown>;
  setParams: (patch: Record<string, unknown>) => void;
  registerCsv: (key: string, src: CsvSource | null) => void;
}

export const PanelContext = createContext<PanelCtx | null>(null);

export function usePanel(): PanelCtx {
  const c = useContext(PanelContext);
  if (!c) throw new Error('usePanel outside a panel');
  return c;
}

/** Same as usePanel but returns null outside a panel (for reusable widgets). */
export function usePanelMaybe(): PanelCtx | null {
  return useContext(PanelContext);
}

/** Typed parameter with default, persisted on the panel (survives reloads). */
export function useParam<T>(key: string, def: T): [T, (v: T) => void] {
  const { params, setParams } = usePanel();
  const v = (params[key] as T | undefined) ?? def;
  return [v, (nv: T) => setParams({ [key]: nv })];
}
