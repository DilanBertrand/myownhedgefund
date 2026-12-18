import { buildFinancials } from './snapshot.mjs';
const UA = 'TerminalEduSnapshot/1.0 (open-source educational app; daily snapshot)';
for (const [sym, cik] of Object.entries({ XOM: '0000034088', BKNG: '0001075531' })) {
  const j = await (await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers: { 'User-Agent': UA } })).json();
  const g = j.facts['us-gaap'];
  const a = buildFinancials(sym, g, 'annual'), q = buildFinancials(sym, g, 'quarter');
  console.log('=====', sym, 'annual rows', a.income.length, JSON.stringify(a.income.slice(0, 2)).slice(0, 600));
  console.log('quarter', JSON.stringify(q.income.slice(0, 3).map((r) => [r.date, r.items.revenue, r.items.netIncome])));
  const rev = g.Revenues.units.USD.filter((f) => f.end >= '2025-01-01' && f.start === '2025-01-01').map((f) => [f.start, f.end, f.form, f.filed, f.val]);
  console.log('XOM rev FY facts', JSON.stringify(rev));
  const ni = Object.keys(g).filter((k) => /NetIncome|ProfitLoss/.test(k)).map((k) => { const u = Object.values(g[k].units)[0]; const last = u.reduce((m, f) => (f.end > m ? f.end : m), ''); return k + '@' + last; });
  console.log('net income tags', ni.join(' '));
}
