/**
 * CRYPTO — market overview: total market cap, dominance, top coins with
 * 1h/24h/7d heatmap, 7-day sparklines, and live prices for Binance-listed coins.
 */
import { useEffect, useMemo, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { useData } from '../../lib/data/useData';
import { cg, binance } from '../../lib/data/market';
import { Async, SourceBadge } from '../../components/data';
import { DataTable, type Column } from '../../components/DataTable';
import { Sparkline } from '../../components/Sparkline';
import { Summary, LearnNote } from '../../components/learn';
import { Stat } from '../../components/ui';
import { ChartBox, RC } from '../../components/ChartBox';
import { fmtMoney, fmtPct, fmtPrice, heatColor, signClass } from '../../lib/format';
import { useWorkspace } from '../../store/workspace';

export default function CRYPTO() {
  const g = useData('cg:global', () => cg.global(), { refreshMs: 5 * 60_000, maxAgeMs: 2 * 60_000 });
  const m = useData('cg:markets', () => cg.markets(100), { refreshMs: 2 * 60_000, maxAgeMs: 60_000 });
  const [live, setLive] = useState<Record<string, number>>({});

  const top = useMemo(() => (m.data ?? []).slice(0, 30).map((c) => c.symbol.toUpperCase()).filter((s) => !['USDT', 'USDC', 'DAI', 'USDE', 'FDUSD', 'STETH', 'WBTC', 'WSTETH', 'WEETH', 'USDS', 'BUIDL', 'USD1', 'WBT', 'PYUSD', 'BSC-USD'].includes(s)), [m.data]);
  useEffect(() => {
    if (!top.length) return;
    return binance.stream(top.map((s) => `${s.toLowerCase()}usdt@miniTicker`), (_s, d) => {
      const x = d as { s: string; c: string };
      setLive((l) => ({ ...l, [x.s.replace(/USDT$/, '')]: +x.c }));
    });
  }, [top.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  type R = cg.CoinMarket;
  const cols: Column<R>[] = [
    { key: 'rank', label: '#', value: (r) => r.market_cap_rank, width: 24 },
    { key: 'coin', label: 'Coin', align: 'left', value: (r) => r.symbol.toUpperCase(), render: (r) => <span className="inline-flex items-center gap-1.5"><img src={r.image} alt="" className="w-3.5 h-3.5" loading="lazy" /><span className="num text-zinc-100">{r.symbol.toUpperCase()}</span><span className="text-muted truncate max-w-24">{r.name}</span></span> },
    { key: 'price', label: 'Price', value: (r) => live[r.symbol.toUpperCase()] ?? r.current_price, render: (r) => <span>{fmtPrice(live[r.symbol.toUpperCase()] ?? r.current_price)}{live[r.symbol.toUpperCase()] !== undefined && <span className="ml-1 text-up text-[8px]">●</span>}</span> },
    { key: '1h', label: '1h', value: (r) => r.price_change_percentage_1h_in_currency, bg: (r) => heatColor((r.price_change_percentage_1h_in_currency ?? 0) / 100, 0.02), render: (r) => <span className={signClass(r.price_change_percentage_1h_in_currency)}>{fmtPct((r.price_change_percentage_1h_in_currency ?? NaN) / 100, 1, true)}</span> },
    { key: '24h', label: '24h', value: (r) => r.price_change_percentage_24h, bg: (r) => heatColor(r.price_change_percentage_24h / 100, 0.08), render: (r) => <span className={signClass(r.price_change_percentage_24h)}>{fmtPct(r.price_change_percentage_24h / 100, 1, true)}</span> },
    { key: '7d', label: '7d', value: (r) => r.price_change_percentage_7d_in_currency, bg: (r) => heatColor((r.price_change_percentage_7d_in_currency ?? 0) / 100, 0.15), render: (r) => <span className={signClass(r.price_change_percentage_7d_in_currency)}>{fmtPct((r.price_change_percentage_7d_in_currency ?? NaN) / 100, 1, true)}</span> },
    { key: 'mcap', label: 'Mkt cap', info: 'market-cap', value: (r) => r.market_cap, render: (r) => fmtMoney(r.market_cap) },
    { key: 'vol', label: 'Vol 24h', info: 'volume', value: (r) => r.total_volume, render: (r) => fmtMoney(r.total_volume) },
    { key: 'ath', label: 'From ATH', info: 'ath', value: (r) => r.ath_change_percentage, render: (r) => <span className="text-zinc-400">{fmtPct(r.ath_change_percentage / 100, 0)}</span> },
    { key: 'spark', label: '7d chart', value: () => '', render: (r) => <Sparkline data={r.sparkline_in_7d?.price ?? []} width={80} height={18} />, align: 'center' },
  ];

  return (
    <div className="p-2 space-y-2">
      <Async state={g} what="global crypto stats" >
        {(gd) => {
          const d = gd.data;
          const dom = Object.entries(d.market_cap_percentage).sort((a, b) => b[1] - a[1]);
          const pie = [...dom.slice(0, 5).map(([k, v]) => ({ name: k.toUpperCase(), value: v })), { name: 'Other', value: 100 - dom.slice(0, 5).reduce((s, x) => s + x[1], 0) }];
          const up = (m.data ?? []).filter((c) => c.price_change_percentage_24h > 0).length;
          return (
            <>
              <Summary lines={[
                `The whole crypto market is worth ${fmtMoney(d.total_market_cap.usd)}, ${d.market_cap_change_percentage_24h_usd >= 0 ? 'up' : 'down'} ${fmtPct(Math.abs(d.market_cap_change_percentage_24h_usd) / 100, 1)} in 24 hours.`,
                `Bitcoin makes up ${d.market_cap_percentage.btc.toFixed(1)}% of it (its "dominance")${d.market_cap_percentage.btc > 55 ? ' — high, meaning money is concentrated in the largest, least risky coin' : ' — money is spread into altcoins, a sign of risk appetite'}.`,
                m.data ? `${up} of the top ${m.data.length} coins are up today — ${up > m.data.length * 0.65 ? 'a broad rally' : up < m.data.length * 0.35 ? 'broad weakness' : 'a mixed market'}.` : '',
              ]} />
              <div className="grid grid-cols-[1fr_180px] gap-2">
                <div className="grid grid-cols-3 gap-2 border border-line rounded p-2 content-start">
                  <Stat label="Total market cap" info="market-cap" value={fmtMoney(d.total_market_cap.usd)} sub={<span className={signClass(d.market_cap_change_percentage_24h_usd)}>{fmtPct(d.market_cap_change_percentage_24h_usd / 100, 2, true)} 24h</span>} />
                  <Stat label="24h volume" info="volume" value={fmtMoney(d.total_volume.usd)} />
                  <Stat label="Coins tracked" value={d.active_cryptocurrencies.toLocaleString()} />
                  <Stat label="BTC dominance" info="dominance" value={`${d.market_cap_percentage.btc.toFixed(1)}%`} />
                  <Stat label="ETH dominance" info="dominance" value={`${d.market_cap_percentage.eth.toFixed(1)}%`} />
                  <Stat label="Stablecoins (USDT+USDC)" info="stablecoin" value={`${((d.market_cap_percentage.usdt ?? 0) + (d.market_cap_percentage.usdc ?? 0)).toFixed(1)}%`} />
                </div>
                <ChartBox title="Dominance" info="dominance" height={110} name="dominance">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={pie} dataKey="value" nameKey="name" innerRadius={26} outerRadius={46} stroke="#0b0f14">
                        {pie.map((_, i) => <Cell key={i} fill={RC.colors[i % RC.colors.length]} />)}
                      </Pie>
                      <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(1)}%`} />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartBox>
              </div>
            </>
          );
        }}
      </Async>
      <Async state={m} what="coin markets">
        {(rows) => (
          <DataTable rows={rows} columns={cols} rowKey={(r) => r.id} csvName="crypto-markets" initialSort="mcap"
            onRowClick={(r) => useWorkspace.getState().openFunction('GP', { symbol: r.symbol.toUpperCase(), kind: 'crypto', name: r.name })}
            toolbar={<span className="text-[10px] text-muted">Top 100 by market cap · click a row for its chart · ● = live via Binance</span>} />
        )}
      </Async>
      <LearnNote>Shading shows % change: green up, red down, darker = bigger. A coin falling much more than Bitcoin on a red day is showing higher risk (higher beta to the crypto market).</LearnNote>
      <div className="text-[10px] text-muted flex gap-3"><span>Market data: CoinGecko (~1–2 min delay)</span><span>Live ticks: Binance</span>{g.data && <SourceBadge meta={{ source: 'CoinGecko', asOf: Date.now(), delay: '~1 min' }} compact />}</div>
    </div>
  );
}
