/** NEWS — headlines for the panel's ticker, or market-wide when no ticker / crypto. */
import { useState } from 'react';
import { usePanel, useParam } from '../../components/PanelContext';
import { useData } from '../../lib/data/useData';
import { getNews, getCryptoNews } from '../../lib/data/market';
import { Async, SourceBadge } from '../../components/data';
import { Tabs } from '../../components/ui';
import { LearnNote } from '../../components/learn';
import { timeAgo } from '../../lib/format';

export default function NEWS() {
  const { security } = usePanel();
  const [scope, setScope] = useParam<'ticker' | 'market'>('scope', 'ticker');
  const [filter, setFilter] = useState('');
  const sym = scope === 'ticker' && security?.kind === 'equity' ? security.symbol : undefined;
  const isCrypto = scope === 'ticker' && security?.kind === 'crypto';
  const state = useData(`news:${isCrypto ? 'crypto' : sym ?? 'market'}`, () => (isCrypto ? getCryptoNews() : getNews(sym)), { refreshMs: 5 * 60_000, maxAgeMs: 5 * 60_000 });
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 px-2 py-1 border-b border-line">
        <Tabs value={scope} onChange={setScope} options={[{ value: 'ticker', label: security ? security.symbol : 'Ticker' }, { value: 'market', label: 'Market' }]} />
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter headlines…" className="flex-1 min-w-0 bg-ink border border-line rounded px-1.5 text-[11px]" />
        {state.data && <SourceBadge meta={state.data.meta} compact />}
      </div>
      <div className="flex-1 overflow-auto">
        <LearnNote className="m-2">Ask: is this news new, and has the price already reacted? Check the move in GP at the headline's time.</LearnNote>
        <Async state={state} what="news">
          {(d) => (
            <ul>
              {d.data.filter((n) => !filter || n.headline.toLowerCase().includes(filter.toLowerCase())).map((n) => (
                <li key={n.id} className="px-2 py-1.5 border-b border-line/50 hover:bg-panel2/60">
                  <a href={n.url} target="_blank" rel="noreferrer noopener" className="block group">
                    <div className="flex gap-2 items-baseline">
                      <span className="num text-[10px] text-muted w-14 shrink-0">{timeAgo(n.datetime)}</span>
                      <span className="text-[12px] text-zinc-100 group-hover:text-accent">{n.headline}</span>
                    </div>
                    <div className="pl-16 text-[10px] text-muted flex gap-2">
                      <span>{n.source}</span>
                      {n.sentimentLabel && <span className={n.sentiment! > 0.15 ? 'text-up' : n.sentiment! < -0.15 ? 'text-down' : ''}>{n.sentimentLabel}</span>}
                      {n.tickers?.length ? <span className="num">{n.tickers.slice(0, 4).join(' ')}</span> : null}
                    </div>
                    {n.summary && <p className="pl-16 text-[11px] text-zinc-400 line-clamp-2">{n.summary}</p>}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Async>
      </div>
    </div>
  );
}
