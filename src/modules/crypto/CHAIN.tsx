/**
 * CHAIN — Bitcoin on-chain dashboard from mempool.space (free, no key, CORS ok):
 * fees, mempool backlog, hashrate, difficulty adjustment and recent blocks.
 */
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useData } from '../../lib/data/useData';
import * as mempool from '../../lib/data/providers/mempool';
import { DataTable } from '../../components/DataTable';
import { ChartBox, RC } from '../../components/ChartBox';
import { Summary, LearnNote } from '../../components/learn';
import { DataState, Skeleton, SourceBadge } from '../../components/data';
import { Stat, Section } from '../../components/ui';
import { fmtPct, signClass, timeAgo } from '../../lib/format';

const EH = 1e18;

export default function CHAIN() {
  const fees = useData('mempool:fees', mempool.fees, { refreshMs: 30_000, maxAgeMs: 30_000 });
  const tip = useData('mempool:tip', mempool.tipHeight, { refreshMs: 30_000, maxAgeMs: 30_000 });
  const hr = useData('mempool:hashrate', mempool.hashrate, { maxAgeMs: 3_600_000 });
  const adj = useData('mempool:diff', mempool.difficultyAdj, { refreshMs: 60_000, maxAgeMs: 60_000 });
  const mp = useData('mempool:stats', mempool.mempoolStats, { refreshMs: 30_000, maxAgeMs: 30_000 });
  const blocks = useData('mempool:blocks', mempool.recentBlocks, { refreshMs: 60_000, maxAgeMs: 60_000 });

  if (fees.error && !fees.data && tip.error) return <div className="p-2"><DataState error={fees.error} onRetry={() => { fees.reload(); tip.reload(); }} what="mempool.space" /></div>;
  if (!fees.data && !tip.data) return <div className="p-2"><Skeleton rows={10} /></div>;
  const f = fees.data, a = adj.data, m = mp.data;
  const hrChart = (hr.data?.hashrates ?? []).map((x) => ({ t: new Date(x.timestamp * 1000).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }), eh: x.avgHashrate / EH }));
  const vMB = m ? m.vsize / 1e6 : undefined;
  return (
    <div className="p-2 space-y-2">
      <div className="flex justify-between items-center"><span className="text-[11px] text-muted">Bitcoin network</span><SourceBadge meta={{ source: 'mempool.space', asOf: fees.updatedAt ?? Date.now(), delay: 'Real-time' }} /></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-line rounded p-2">
        <Stat label="Block height" value={tip.data?.toLocaleString() ?? '—'} valueClass="text-accent" />
        <Stat label="Fast fee" info="sat-vb" value={f ? `${f.fastestFee} sat/vB` : '—'} sub={f ? `1h: ${f.hourFee} · economy: ${f.economyFee}` : undefined} />
        <Stat label="Mempool backlog" info="mempool" value={m ? `${m.count.toLocaleString()} tx` : '—'} sub={vMB !== undefined ? `${vMB.toFixed(1)} vMB ≈ ${Math.ceil(vMB)} blocks` : undefined} />
        <Stat label="Hashrate" info="hashrate" value={hr.data ? `${(hr.data.currentHashrate / EH).toFixed(0)} EH/s` : '—'} />
      </div>
      <Summary lines={[
        f ? `Getting a transaction into the next block costs about ${f.fastestFee} sat/vB — a typical simple payment (~140 vB) would pay ${(f.fastestFee * 140).toLocaleString()} sats. ${f.fastestFee <= 5 ? 'Fees are low; the network is quiet.' : f.fastestFee <= 30 ? 'Fees are moderate.' : 'Fees are high: the network is congested.'}` : '',
        a ? `The next difficulty adjustment in ~${a.remainingBlocks} blocks is estimated at ${fmtPct(a.difficultyChange / 100, 2, true)}: ${a.difficultyChange > 0 ? 'blocks are coming faster than every 10 minutes because more mining power joined' : 'blocks are slower than 10 minutes on average, so mining will get easier'}.` : '',
        hr.data && hrChart.length > 1 ? `Hashrate has changed ${fmtPct(hrChart[hrChart.length - 1].eh / hrChart[0].eh - 1, 0, true)} over the past year — more hashrate means the network is more expensive to attack.` : '',
      ]} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <ChartBox title="Hashrate, 1 year (EH/s)" info="hashrate" height={180} name="hashrate">
          {hr.data ? (
            <ResponsiveContainer>
              <LineChart data={hrChart}>
                <CartesianGrid stroke={RC.grid} />
                <XAxis dataKey="t" {...RC.axis} minTickGap={40} />
                <YAxis {...RC.axis} width={40} />
                <Tooltip {...RC.tooltip} formatter={(v: number) => `${v.toFixed(0)} EH/s`} />
                <Line dataKey="eh" stroke={RC.colors[0]} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : hr.error ? <DataState error={hr.error} onRetry={hr.reload} /> : <Skeleton rows={5} />}
        </ChartBox>
        <Section title="Difficulty adjustment" info="difficulty">
          {a ? (
            <div className="space-y-2 text-[11px]">
              <div className="h-2 bg-ink rounded overflow-hidden border border-line"><div className="h-full bg-accent" style={{ width: `${a.progressPercent}%` }} /></div>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Epoch progress" value={fmtPct(a.progressPercent / 100, 1)} />
                <Stat label="Estimated change" value={fmtPct(a.difficultyChange / 100, 2, true)} valueClass={signClass(a.difficultyChange)} />
                <Stat label="Blocks remaining" value={a.remainingBlocks.toLocaleString()} />
                <Stat label="Estimated date" value={new Date(a.estimatedRetargetDate).toLocaleDateString()} />
              </div>
              <div className="text-muted">Every 2,016 blocks (~2 weeks) Bitcoin re-tunes how hard mining is so blocks keep arriving about every 10 minutes.</div>
            </div>
          ) : adj.error ? <DataState error={adj.error} onRetry={adj.reload} /> : <Skeleton rows={4} />}
        </Section>
      </div>
      {blocks.data ? (
        <DataTable csvName="recent-blocks" rows={blocks.data} rowKey={(b) => b.id} maxHeight={260} columns={[
          { key: 'h', label: 'Height', align: 'left', value: (b) => b.height, render: (b) => <span className="num text-accent">{b.height.toLocaleString()}</span> },
          { key: 't', label: 'Mined', value: (b) => b.timestamp, render: (b) => <span className="text-muted">{timeAgo(b.timestamp * 1000)}</span> },
          { key: 'pool', label: 'Pool', align: 'left', value: (b) => b.extras?.pool?.name ?? '' },
          { key: 'tx', label: 'Transactions', value: (b) => b.tx_count, render: (b) => <span className="num">{b.tx_count.toLocaleString()}</span> },
          { key: 'size', label: 'Size (MB)', value: (b) => b.size / 1e6, render: (b) => <span className="num">{(b.size / 1e6).toFixed(2)}</span> },
          { key: 'fee', label: 'Median fee (sat/vB)', info: 'sat-vb', value: (b) => b.extras?.medianFee ?? 0, render: (b) => <span className="num">{b.extras?.medianFee?.toFixed(1) ?? '—'}</span> },
        ]} />
      ) : blocks.error ? <DataState error={blocks.error} onRetry={blocks.reload} what="recent blocks" /> : <Skeleton rows={6} />}
      <LearnNote title="Why on-chain data matters">Fees and mempool size show real demand for block space. Hashrate shows how much computing power secures the network. Neither predicts price reliably, but sudden changes (fee spikes, hashrate drops) often accompany big events.</LearnNote>
    </div>
  );
}
