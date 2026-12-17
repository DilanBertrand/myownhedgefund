import { TERMS_A } from './glossaryA';
import { TERMS_B } from './glossaryB';
import { TERMS_C } from './glossaryC';
import type { Term } from './glossaryTypes';
export type { Term } from './glossaryTypes';

export const GLOSSARY: Term[] = [...TERMS_A, ...TERMS_B, ...TERMS_C].sort((a, b) => a.term.localeCompare(b.term));
export const TERM_BY_ID: Record<string, Term> = Object.fromEntries(GLOSSARY.map((t) => [t.id, t]));

export function searchGlossary(q: string): Term[] {
  const s = q.trim().toLowerCase();
  if (!s) return GLOSSARY;
  return GLOSSARY.map((t) => {
    let score = 0;
    if (t.id === s || t.term.toLowerCase() === s) score += 100;
    if (t.term.toLowerCase().includes(s)) score += 20;
    if (t.what.toLowerCase().includes(s)) score += 5;
    if (t.read.toLowerCase().includes(s) || t.example.toLowerCase().includes(s)) score += 1;
    return { t, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.t);
}
