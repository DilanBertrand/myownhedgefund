import { readFile } from 'node:fs/promises';
import { cikFor } from './snapshot.mjs';
const src = await readFile('src/lib/data/universe.ts', 'utf8');
const eq = [...src.matchAll(/\['([A-Z.]+)', '([^']+)', '[^']+'\]/g)].map((m) => [m[1], m[2]]);
let ok = 0; const miss = [];
for (const [sym, name] of eq) { const c = await cikFor(sym, name); if (c) ok++; else miss.push(sym); if (['XOM', 'BRK.B', 'GOOGL', 'JPM', 'C'].includes(sym)) console.log('CIK', sym, c); await new Promise((r) => setTimeout(r, 120)); }
console.log('RESULT ok', ok, 'of', eq.length, 'missing', miss.join(' ') || 'none');
const UA = 'TerminalEduSnapshot/1.0 (open-source educational app; daily snapshot)';
const r = await fetch('https://efts.sec.gov/LATEST/search-index?keysTyped=XOM', { headers: { 'User-Agent': UA } });
console.log('XOMHITS', JSON.stringify((await r.json()).hits.hits.slice(0, 4).map((h) => [h._id, h._source.entity, h._source.tickers])));
