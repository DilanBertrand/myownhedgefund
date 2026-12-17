/**
 * HDS — insider transactions (executives and directors buying or selling
 * their own company's shares). Institutional holdings need a paid feed.
 */
import { useData } from '../../lib/data/useData';
import { getInsiders } from '../../lib/data/market';
import { Async, SourceBadge } from '../../components/data';
import { Summary, LearnNote } from '../../components/learn';
import { Section } from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import { fmtCompact, fmtPrice, signClass } from '../../lib/format';
import { useSec, EquityOnly } from '../shared';
import type { InsiderTx } from '../../lib/data/types';

// SEC Form 4 transaction codes, in plain English.
const CODES: Record<string, string> = { P: 'Open-market buy', S: 'Open-market sale', A: 'Grant / award', M: 'Option exercise', F: 'Tax withholding', G: 'Gift', D: 'Sale to issuer', C: 'Conversion', X: 'Option exercise' };

export default function HDS() {
  const sec = useSec();
  const ins = useData(sec.kind === 'equity' ? `insiders:${sec.symbol}` : null, () => getInsiders(sec.symbol), { maxAgeMs: 6 * 3_600_000 });
  if (sec.kind !== 'equity') return <EquityOnly sec={sec} fn="HDS" />;
  return (
    <div className="p-2 space-y-2">
      <Async state={ins} what="insider transactions (needs a free Finnhub key)">
        {(d) => (
          <>
            <Summary lines={summary(d.data)} />
            <Section title="Insider transactions (SEC Form 4)" info="insider-transaction" right={<SourceBadge meta={d.meta} />}>
              <DataTable rows={d.data} rowKey={(t, i) => `${t.name}${t.date}${i}`} csvName={`insiders-${sec.symbol}`} initialSort="date" columns={[
                { key: 'date', label: 'Date', align: 'left', value: (t) => t.date, render: (t) => <span className="num">{t.date}</span> },
                { key: 'name', label: 'Insider', align: 'left', value: (t) => t.name },
                { key: 'code', label: 'Type', align: 'left', value: (t) => t.code, render: (t) => <span className={t.code === 'P' ? 'text-up' : t.code === 'S' ? 'text-down' : 'text-muted'}>{CODES[t.code ?? ''] ?? t.code}</span> },
                { key: 'chg', label: 'Shares Δ', value: (t) => t.change, render: (t) => <span className={`num ${signClass(t.change)}`}>{fmtCompact(t.change, 1)}</span> },
                { key: 'px', label: 'Price', value: (t) => t.price, render: (t) => <span className="num">{t.price ? fmtPrice(t.price) : '—'}</span> },
                { key: 'val', label: 'Value', value: (t) => (t.price ? t.price * t.change : undefined), render: (t) => <span className={`num ${signClass(t.change)}`}>{t.price ? fmtCompact(t.price * t.change, 1) : '—'}</span> },
                { key: 'held', label: 'Held after', value: (t) => t.shares, render: (t) => <span className="num text-muted">{fmtCompact(t.shares, 1)}</span> },
              ]} />
            </Section>
          </>
        )}
      </Async>
      <Section title="Institutional holders" info="institutional">
        <p className="text-[11px] text-zinc-400">Lists of fund holdings (13F filings) are only available on paid tiers of the supported providers, so they are not shown. You can read them free at the SEC's EDGAR site or on the company's investor-relations page.</p>
      </Section>
      <LearnNote title="Why insiders matter">Insiders sell for many reasons (taxes, diversification, a new house) — so routine selling means little. <b>Open-market buying</b> is rarer and more telling: executives putting their own cash in usually expect the price to rise. Grants and option exercises are compensation, not a signal.</LearnNote>
    </div>
  );
}

function summary(tx: InsiderTx[]): string[] {
  const cutoff = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
  const recent = tx.filter((t) => t.date >= cutoff);
  const val = (c: string) => recent.filter((t) => t.code === c).reduce((s, t) => s + Math.abs(t.change * (t.price ?? 0)), 0);
  const buys = val('P'), sells = val('S');
  const nb = recent.filter((t) => t.code === 'P').length, ns = recent.filter((t) => t.code === 'S').length;
  if (!recent.length) return ['No insider transactions reported in the last 6 months.'];
  return [
    `Last 6 months: ${nb} open-market buys (${fmtCompact(buys)}) and ${ns} sales (${fmtCompact(sells)}).`,
    nb > 0 && buys > sells ? 'Net insider buying — a mildly positive sign.' : nb === 0 ? 'No insider buying — selling alone is usually routine (taxes, diversification).' : 'Selling outweighs buying, which is typical.',
  ];
}
