import { useSettings } from '../store/settings';
import { useWorkspace } from '../store/workspace';
import { Btn } from './ui';

/** First-run banner explaining how to drive the terminal. */
export function Welcome() {
  const onboarded = useSettings((s) => s.onboarded);
  const set = useSettings((s) => s.set);
  if (onboarded) return null;
  const open = (fn: string) => useWorkspace.getState().openFunction(fn, undefined, { group: null });
  return (
    <div className="mx-1 mt-1 rounded border border-sky-700/50 bg-sky-950/40 px-3 py-2 text-[12px] text-sky-100 flex flex-wrap items-center gap-x-4 gap-y-1">
      <b className="text-sky-200">Welcome to Terminal.</b>
      <span>Press <kbd className="px-1 border border-sky-700 rounded">Ctrl K</kbd> and type <span className="num text-white">AAPL US EQUITY GP</span>, <span className="num text-white">BTC CRYPTO</span>, <span className="num text-white">YCRV</span> — or just ask “is this stock expensive?”.</span>
      <span>Click any <span className="inline-flex w-3.5 h-3.5 rounded-full border border-sky-500 text-[9px] items-center justify-center">?</span> to learn a term; “Explain” on each panel tells you what to look at.</span>
      <span>No keys needed to start: stocks show real prices from the last market close, crypto is live, and everything works offline after <b className="text-sky-300">✈ Save for offline</b>. A free key adds live stock prices.</span>
      <div className="flex gap-1.5 ml-auto">
        <Btn variant="primary" onClick={() => open('SET')}>Add free API keys</Btn>
        <Btn onClick={() => open('HELP')}>All functions</Btn>
        <Btn variant="ghost" onClick={() => set({ onboarded: true })}>Dismiss</Btn>
      </div>
    </div>
  );
}
