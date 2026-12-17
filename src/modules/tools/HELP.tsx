/** HELP — every function with a one-line description, plus how commands and shortcuts work. */
import { FUNCTIONS, type Category } from '../../lib/learn/functions';
import { useWorkspace } from '../../store/workspace';
import { Section } from '../../components/ui';

const ORDER: Category[] = ['Equities', 'Valuation', 'Screening', 'Options', 'Fixed income', 'Crypto', 'Macro & FX', 'Portfolio & risk', 'Tools', 'System'];

export default function HELP() {
  const open = (code: string) => useWorkspace.getState().openFunction(code);
  return (
    <div className="p-2 space-y-2 text-[12px]">
      <Section title="How commands work">
        <div className="space-y-1.5">
          <p>Press <kbd className="px-1 border border-line rounded">Ctrl K</kbd> (or <kbd className="px-1 border border-line rounded">/</kbd>) and type. The pattern is <span className="num text-accent">TICKER [MARKET] YELLOW-KEY FUNCTION</span>, like a Bloomberg terminal:</p>
          <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-0.5 num text-[11px]">
            <li><span className="text-zinc-100">AAPL US EQUITY GP</span> <span className="text-muted font-sans">— Apple price chart</span></li>
            <li><span className="text-zinc-100">MSFT FA</span> <span className="text-muted font-sans">— Microsoft financials</span></li>
            <li><span className="text-zinc-100">BTC CRYPTO</span> <span className="text-muted font-sans">— Bitcoin live chart</span></li>
            <li><span className="text-zinc-100">ETH CRYPTO DEPTH</span> <span className="text-muted font-sans">— Ether order book</span></li>
            <li><span className="text-zinc-100">EURUSD CURNCY GP</span> <span className="text-muted font-sans">— euro/dollar chart</span></li>
            <li><span className="text-zinc-100">US10Y</span> <span className="text-muted font-sans">— 10-year Treasury → yield curve</span></li>
            <li><span className="text-zinc-100">DES</span> <span className="text-muted font-sans">— run a function on the current ticker</span></li>
            <li><span className="text-zinc-100">NVDA</span> <span className="text-muted font-sans">— switch the focused colour group to NVDA</span></li>
          </ul>
          <p>Yellow keys: <span className="num">EQUITY · CRYPTO · CURNCY · GOVT</span>. You can also type a plain question — <i>“is this stock expensive?”</i>, <i>“show me bonds”</i>, <i>“how risky is my portfolio”</i> — and the bar suggests the right screen.</p>
          <p><b className="text-accent">Security groups:</b> the coloured square on each panel links it to a group. All panels of one colour follow the same ticker. Click the square to change it.</p>
        </div>
      </Section>
      <Section title="Keyboard shortcuts">
        <ul className="grid sm:grid-cols-2 gap-x-4 text-[11px]">
          <li><kbd className="num">Ctrl/⌘ K</kbd> or <kbd className="num">/</kbd> — focus command bar</li>
          <li><kbd className="num">Enter</kbd> — open (reuses an existing panel of that function)</li>
          <li><kbd className="num">Shift Enter</kbd> — open in a new panel</li>
          <li><kbd className="num">↑ ↓</kbd> — move through suggestions · <kbd className="num">Tab</kbd> — complete ticker</li>
          <li><kbd className="num">Esc</kbd> — close menus and dialogs</li>
          <li><kbd className="num">F1</kbd> — this help</li>
        </ul>
      </Section>
      {ORDER.map((cat) => (
        <Section key={cat} title={cat}>
          <table className="w-full">
            <tbody>
              {FUNCTIONS.filter((f) => f.category === cat).map((f) => (
                <tr key={f.code} className="border-b border-line/40 hover:bg-panel2 cursor-pointer" onClick={() => open(f.code)}>
                  <td className="num text-accent py-0.5 pr-2 w-14 align-top">{f.code}</td>
                  <td className="text-zinc-100 pr-2 w-44 align-top">{f.name}</td>
                  <td className="text-zinc-400">{f.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      ))}
    </div>
  );
}
