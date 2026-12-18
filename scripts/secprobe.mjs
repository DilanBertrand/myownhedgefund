import { readFile } from 'node:fs/promises';
const UA = 'TerminalEduSnapshot/1.0 (open-source educational app; daily snapshot)';
const src = await readFile('src/lib/data/universe.ts', 'utf8');
const eq = [...src.matchAll(/\['([A-Z.]+)', '([^']+)', '[^']+'\]/g)].map((m) => [m[1], m[2]]);
console.log('symbols', eq.length);
const norm = (t) => String(t ?? '').toUpperCase().replace(/[.-]/g, '');
async function search(q) { const r = await fetch(`https://efts.sec.gov/LATEST/search-index?keysTyped=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA } }); return r.ok ? (await r.json())?.hits?.hits ?? [] : []; }
for (const [sym, name] of eq) {
  const want = norm(sym);
  const tick = (h) => [].concat(h?._source?.tickers ?? h?._source?.ticker ?? []);
  const h1 = await search(sym.replace('.', '-'));
  const e1 = h1.find((h) => tick(h).some((t) => norm(t) === want));
  if (e1) continue;
  const h2 = await search(name);
  const e2 = h2.find((h) => tick(h).some((t) => norm(t) === want));
  console.log('NOEXACT', sym, '| first:', h1[0]?._id, h1[0]?._source?.entity ?? h1[0]?._source?.display_names, JSON.stringify(tick(h1[0])), '| byName:', e2 ? e2._id + ' ' + (e2._source.entity ?? e2._source.display_names) : 'none', '| sample source keys', Object.keys(h1[0]?._source ?? {}).join(','));
  await new Promise((r) => setTimeout(r, 150));
}
console.log('done');
