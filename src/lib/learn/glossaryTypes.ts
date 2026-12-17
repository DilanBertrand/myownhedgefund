export interface Term {
  id: string;
  term: string;
  category: string;
  /** what it is, in one sentence */
  what: string;
  /** how to read it: what's high/low/good/bad */
  read: string;
  /** a quick real-world example */
  example: string;
  related: string[];
}

export function t(id: string, term: string, category: string, what: string, read: string, example: string, related: string[] = []): Term {
  return { id, term, category, what, read, example, related };
}
