/** NOTE — research notes saved in this browser, optionally tied to a ticker. */
import { useMemo, useState } from 'react';
import { useUser } from '../../store/user';
import { usePanel } from '../../components/PanelContext';
import { Btn, Input } from '../../components/ui';
import { downloadText } from '../../lib/export';
import { timeAgo } from '../../lib/format';

export default function NOTE() {
  const notes = useUser((s) => s.notes);
  const { upsertNote, deleteNote } = useUser.getState();
  const { security } = usePanel();
  const [sel, setSel] = useState<string | undefined>(notes[0]?.id);
  const [q, setQ] = useState('');
  const list = useMemo(() => notes.filter((n) => !q || (n.title + n.body + (n.symbol ?? '')).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updated - a.updated), [notes, q]);
  const cur = notes.find((n) => n.id === sel);
  const create = () => {
    const id = Math.random().toString(36).slice(2, 10);
    upsertNote({ id, title: security ? `${security.symbol} thesis` : 'New note', body: security ? `Why I'm interested:\n\nWhat could go wrong:\n\nWhat would change my mind:\n` : '', updated: Date.now(), symbol: security?.symbol });
    setSel(id);
  };
  return (
    <div className="h-full grid grid-cols-[minmax(140px,32%)_1fr]">
      <div className="border-r border-line flex flex-col min-h-0">
        <div className="p-1.5 flex gap-1 border-b border-line"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="flex-1 min-w-0" /><Btn size="xs" onClick={create}>+ New</Btn></div>
        <ul className="overflow-auto flex-1">
          {list.map((n) => (
            <li key={n.id}><button onClick={() => setSel(n.id)} className={`w-full text-left px-2 py-1 border-b border-line/40 hover:bg-panel2 ${sel === n.id ? 'bg-accent/10' : ''}`}>
              <div className="text-[12px] text-zinc-100 truncate">{n.title || 'Untitled'}</div>
              <div className="text-[10px] text-muted flex gap-1">{n.symbol && <span className="num text-accent">{n.symbol}</span>}{timeAgo(n.updated)}</div>
            </button></li>
          ))}
        </ul>
        <button className="text-[10px] text-muted hover:text-accent p-1 border-t border-line" onClick={() => downloadText(`notes-${new Date().toISOString().slice(0, 10)}.md`, notes.map((n) => `# ${n.title}${n.symbol ? ` (${n.symbol})` : ''}\n_${new Date(n.updated).toLocaleString()}_\n\n${n.body}\n`).join('\n---\n\n'))}>⭳ Export all as Markdown</button>
      </div>
      {cur ? (
        <div className="flex flex-col min-h-0 p-2 gap-1.5">
          <div className="flex gap-1.5">
            <Input value={cur.title} onChange={(e) => upsertNote({ ...cur, title: e.target.value, updated: Date.now() })} className="flex-1 text-[13px]" />
            <Input value={cur.symbol ?? ''} onChange={(e) => upsertNote({ ...cur, symbol: e.target.value.toUpperCase() || undefined, updated: Date.now() })} placeholder="Ticker" className="w-20 num" />
            <Btn size="xs" variant="danger" onClick={() => { deleteNote(cur.id); setSel(undefined); }}>Delete</Btn>
          </div>
          <textarea value={cur.body} onChange={(e) => upsertNote({ ...cur, body: e.target.value, updated: Date.now() })} className="flex-1 min-h-[120px] bg-ink border border-line rounded p-2 text-[12px] leading-relaxed outline-none focus:border-accent/60 resize-none" placeholder="Write your thesis, risks and what would change your mind…" />
          <div className="text-[10px] text-muted">Saved automatically in this browser only.</div>
        </div>
      ) : <div className="text-muted p-4 text-center text-[11px]">Select or create a note.</div>}
    </div>
  );
}
