/** Which stock the friendly "stock report" page is showing (Home view only). */
import { create } from 'zustand';
import type { Security } from '../lib/data/types';

interface NavState { stock: Security | null; open: (s: Security) => void; close: () => void }
export const useNav = create<NavState>((set) => ({ stock: null, open: (s) => { set({ stock: s }); window.scrollTo?.(0, 0); }, close: () => set({ stock: null }) }));
