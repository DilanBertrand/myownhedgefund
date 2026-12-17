/**
 * Workspace state: which panels are open, where they sit, which ticker each
 * "security group" (link colour) is showing, and saved layouts. Persisted to localStorage.
 */
import { create } from 'zustand';
import { useSettings } from './settings';
import { persist } from 'zustand/middleware';
import type { Layout } from 'react-grid-layout';
import type { Security } from '../lib/data/types';
import { FN_BY_CODE } from '../lib/learn/functions';

export type GroupId = 'amber' | 'cyan' | 'magenta' | 'lime';
export const GROUPS: { id: GroupId; color: string; label: string }[] = [
  { id: 'amber', color: '#4da3ff', label: 'Amber' },
  { id: 'cyan', color: '#7cc4ff', label: 'Cyan' },
  { id: 'magenta', color: '#c9d4e3', label: 'Magenta' },
  { id: 'lime', color: '#2f6fd6', label: 'Lime' },
];

export interface PanelState {
  id: string;
  fn: string;
  group: GroupId | null;
  /** own security when not linked to a group */
  security?: Security;
  params?: Record<string, unknown>;
}

export interface SavedLayout { name: string; panels: PanelState[]; layout: Layout[]; groups: Record<GroupId, Security> }

interface WorkspaceState {
  panels: PanelState[];
  layout: Layout[];
  groups: Record<GroupId, Security>;
  focusedId: string | null;
  maximizedId: string | null;
  saved: SavedLayout[];
  history: string[];
  openFunction: (fn: string, sec?: Security, opts?: { newPanel?: boolean; replace?: boolean; params?: Record<string, unknown>; group?: GroupId | null }) => string;
  loadSecurity: (sec: Security, panelId?: string) => void;
  setPanelSecurity: (panelId: string, sec: Security) => void;
  closePanel: (id: string) => void;
  focus: (id: string) => void;
  setLayout: (l: Layout[]) => void;
  setGroup: (id: string, g: GroupId | null) => void;
  setParams: (id: string, patch: Record<string, unknown>) => void;
  toggleMax: (id: string) => void;
  saveLayout: (name: string) => void;
  loadLayout: (name: string) => void;
  deleteLayout: (name: string) => void;
  resetLayout: (preset?: string) => void;
  pushHistory: (cmd: string) => void;
}

let counter = Date.now() % 100000;
const newId = () => `p${(counter++).toString(36)}`;

const AAPL: Security = { symbol: 'AAPL', kind: 'equity', name: 'Apple Inc.' };
const BTC: Security = { symbol: 'BTC', kind: 'crypto', name: 'Bitcoin' };

export const PRESETS: Record<string, { name: string; panels: Omit<PanelState, 'id'>[]; boxes: { x: number; y: number; w: number; h: number }[] }> = {
  overview: {
    name: 'Market overview',
    panels: [
      { fn: 'W', group: 'amber' }, { fn: 'GP', group: 'amber' }, { fn: 'DES', group: 'amber' },
      { fn: 'NEWS', group: 'amber' }, { fn: 'CRYPTO', group: null }, { fn: 'YCRV', group: null },
    ],
    boxes: [{ x: 0, y: 0, w: 6, h: 15 }, { x: 6, y: 0, w: 11, h: 15 }, { x: 17, y: 0, w: 7, h: 15 }, { x: 0, y: 15, w: 7, h: 13 }, { x: 7, y: 15, w: 10, h: 13 }, { x: 17, y: 15, w: 7, h: 13 }],
  },
  equity: {
    name: 'Equity research',
    panels: [{ fn: 'DES', group: 'amber' }, { fn: 'GP', group: 'amber' }, { fn: 'FA', group: 'amber' }, { fn: 'RV', group: 'amber' }, { fn: 'EE', group: 'amber' }, { fn: 'NEWS', group: 'amber' }],
    boxes: [{ x: 0, y: 0, w: 7, h: 15 }, { x: 7, y: 0, w: 10, h: 15 }, { x: 17, y: 0, w: 7, h: 15 }, { x: 0, y: 15, w: 12, h: 14 }, { x: 12, y: 15, w: 6, h: 14 }, { x: 18, y: 15, w: 6, h: 14 }],
  },
  crypto: {
    name: 'Crypto desk',
    panels: [{ fn: 'CRYPTO', group: null }, { fn: 'GP', group: 'cyan' }, { fn: 'DEPTH', group: 'cyan' }, { fn: 'FUND', group: null }, { fn: 'CHAIN', group: null }],
    boxes: [{ x: 0, y: 0, w: 10, h: 15 }, { x: 10, y: 0, w: 14, h: 15 }, { x: 0, y: 15, w: 10, h: 15 }, { x: 10, y: 15, w: 7, h: 15 }, { x: 17, y: 15, w: 7, h: 15 }],
  },
  macro: {
    name: 'Rates & macro',
    panels: [{ fn: 'YCRV', group: null }, { fn: 'SPRD', group: null }, { fn: 'ECO', group: null }, { fn: 'FXC', group: null }],
    boxes: [{ x: 0, y: 0, w: 12, h: 16 }, { x: 12, y: 0, w: 12, h: 16 }, { x: 0, y: 16, w: 14, h: 16 }, { x: 14, y: 16, w: 10, h: 16 }],
  },
  options: {
    name: 'Options lab',
    panels: [{ fn: 'OV', group: 'amber' }, { fn: 'OSA', group: 'amber' }, { fn: 'OMON', group: 'amber' }, { fn: 'IVS', group: 'amber' }],
    boxes: [{ x: 0, y: 0, w: 9, h: 18 }, { x: 9, y: 0, w: 15, h: 18 }, { x: 0, y: 18, w: 13, h: 15 }, { x: 13, y: 18, w: 11, h: 15 }],
  },
};

function fromPreset(key: string) {
  const p = PRESETS[key] ?? PRESETS.overview;
  const panels = p.panels.map((x) => ({ ...x, id: newId() }));
  const layout = panels.map((x, i) => ({ i: x.id, ...p.boxes[i], minW: 4, minH: 6 }));
  return { panels, layout };
}

const initial = fromPreset('overview');

export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      panels: initial.panels,
      layout: initial.layout,
      groups: { amber: AAPL, cyan: BTC, magenta: { symbol: 'MSFT', kind: 'equity', name: 'Microsoft Corp.' }, lime: { symbol: 'ETH', kind: 'crypto', name: 'Ethereum' } },
      focusedId: initial.panels[1].id,
      maximizedId: null,
      saved: [],
      history: [],

      openFunction: (fn, sec, opts = {}) => {
        // opening any function from the friendly Home page switches to the panel workspace
        if (useSettings.getState().view !== 'pro') useSettings.getState().set({ view: 'pro' });
        const s = get();
        const def = FN_BY_CODE[fn];
        const focused = s.panels.find((p) => p.id === s.focusedId);
        // Which group should the new/updated panel follow?
        const group: GroupId | null = opts.group !== undefined ? opts.group : def?.usesSecurity ? (focused?.group ?? 'amber') : null;
        if (sec && group) set({ groups: { ...s.groups, [group]: sec } });
        // 1) replace the focused panel's function
        if (opts.replace && focused) {
          set({ panels: s.panels.map((p) => (p.id === focused.id ? { ...p, fn, params: opts.params, security: !group && sec ? sec : p.security } : p)) });
          return focused.id;
        }
        // 2) reuse an existing panel showing this function in the same group
        if (!opts.newPanel) {
          const existing = s.panels.find((p) => p.fn === fn && (p.group === group || !def?.usesSecurity));
          if (existing) {
            set({ focusedId: existing.id, maximizedId: s.maximizedId ? existing.id : null,
              panels: get().panels.map((p) => (p.id === existing.id ? { ...p, params: opts.params ? { ...p.params, ...opts.params } : p.params, security: !p.group && sec ? sec : p.security } : p)) });
            return existing.id;
          }
        }
        // 3) open a new panel at the bottom
        const id = newId();
        const size = def?.size ?? { w: 12, h: 14 };
        const maxY = s.layout.reduce((m, l) => Math.max(m, l.y + l.h), 0);
        set({
          panels: [...s.panels, { id, fn, group, security: !group ? sec : undefined, params: opts.params }],
          layout: [...s.layout, { i: id, x: 0, y: maxY, w: size.w, h: size.h, minW: 4, minH: 6 }],
          focusedId: id,
          maximizedId: s.maximizedId ? id : null,
        });
        return id;
      },
      loadSecurity: (sec, panelId) => {
        const s = get();
        const p = s.panels.find((x) => x.id === (panelId ?? s.focusedId)) ?? s.panels.find((x) => x.group);
        const group = p?.group ?? 'amber';
        if (p && !p.group) set({ panels: s.panels.map((x) => (x.id === p.id ? { ...x, security: sec } : x)) });
        else set({ groups: { ...s.groups, [group]: sec } });
      },
      setPanelSecurity: (panelId, sec) => {
        const p = get().panels.find((x) => x.id === panelId);
        if (!p) return;
        if (p.group) set({ groups: { ...get().groups, [p.group]: sec } });
        else set({ panels: get().panels.map((x) => (x.id === panelId ? { ...x, security: sec } : x)) });
      },
      closePanel: (id) => set((s) => ({ panels: s.panels.filter((p) => p.id !== id), layout: s.layout.filter((l) => l.i !== id), focusedId: s.focusedId === id ? s.panels.find((p) => p.id !== id)?.id ?? null : s.focusedId, maximizedId: s.maximizedId === id ? null : s.maximizedId })),
      focus: (id) => { if (get().focusedId !== id) set({ focusedId: id }); },
      setLayout: (l) => set({ layout: l.map((x) => ({ i: x.i, x: x.x, y: x.y, w: x.w, h: x.h, minW: 4, minH: 6 })) }),
      setGroup: (id, g) => set((s) => {
        const p = s.panels.find((x) => x.id === id);
        // Unlinking keeps the current security on the panel itself.
        const sec = p?.group ? s.groups[p.group] : p?.security;
        return { panels: s.panels.map((x) => (x.id === id ? { ...x, group: g, security: g ? undefined : sec } : x)) };
      }),
      setParams: (id, patch) => set((s) => ({ panels: s.panels.map((p) => (p.id === id ? { ...p, params: { ...p.params, ...patch } } : p)) })),
      toggleMax: (id) => set((s) => ({ maximizedId: s.maximizedId === id ? null : id })),
      saveLayout: (name) => set((s) => ({ saved: [...s.saved.filter((x) => x.name !== name), { name, panels: s.panels, layout: s.layout, groups: s.groups }] })),
      loadLayout: (name) => {
        const l = get().saved.find((x) => x.name === name);
        if (l) set({ panels: l.panels, layout: l.layout, groups: l.groups, focusedId: l.panels[0]?.id ?? null, maximizedId: null });
      },
      deleteLayout: (name) => set((s) => ({ saved: s.saved.filter((x) => x.name !== name) })),
      resetLayout: (preset = 'overview') => { const p = fromPreset(preset); set({ ...p, focusedId: p.panels[0]?.id ?? null, maximizedId: null }); },
      pushHistory: (cmd) => set((s) => ({ history: [cmd, ...s.history.filter((h) => h !== cmd)].slice(0, 30) })),
    }),
    { name: 'terminal-workspace', version: 1 },
  ),
);

/** The security a panel is currently showing. */
export function usePanelSecurity(p: PanelState): Security | undefined {
  const groups = useWorkspace((s) => s.groups);
  return p.group ? groups[p.group] : p.security;
}
