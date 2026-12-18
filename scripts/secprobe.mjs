const UA = 'TerminalEduSnapshot/1.0 (open-source educational app; daily snapshot)';
const ciks = { XOM: '0000034088', C: '0000831001', BKNG: '0001075531' };
const tags = ['Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'NetIncomeLoss', 'ProfitLoss', 'StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'InterestAndDividendIncomeOperating', 'RevenuesNetOfInterestExpense'];
for (const [sym, cik] of Object.entries(ciks)) {
  const r = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers: { 'User-Agent': UA } });
  console.log('=====', sym, r.status);
  if (!r.ok) continue;
  const j = await r.json(); const g = j.facts?.['us-gaap'] ?? {};
  for (const t of tags) {
    const u = g[t]?.units; if (!u) continue; const arr = Object.values(u)[0];
    const recent = arr.filter((f) => f.end >= '2024-06-01').sort((a, b) => (a.end + a.filed < b.end + b.filed ? 1 : -1)).slice(0, 10);
    console.log(' ', t, 'n=' + arr.length, 'forms=' + [...new Set(arr.map((f) => f.form))].join(','));
    for (const f of recent) console.log('    ', f.start ?? '-', f.end, f.form, f.fp, f.fy, f.filed, f.val);
  }
}
