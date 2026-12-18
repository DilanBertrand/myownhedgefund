import { useSettings } from '../store/settings';
import { useWorkspace } from '../store/workspace';

export function Footer() {
  const keys = useSettings((s) => s.keys);
  const n = Object.values(keys).filter(Boolean).length;
  return (
    <footer className="min-h-[20px] py-0.5 shrink-0 flex items-center gap-3 px-2 border-t border-line bg-[#090c10] text-[10px] text-muted">
      <span className="text-zinc-400 leading-tight">For informational/educational purposes only. Not investment advice. Data may be delayed.</span>
      <span className="ml-auto hidden md:inline">
        <button className="hover:text-accent" onClick={() => useWorkspace.getState().openFunction('SET', undefined, { group: null })}>
          {n ? `${n} API key${n > 1 ? 's' : ''} active` : 'No API keys — stocks show the last market close'}
        </button>
      </span>
      <span className="hidden md:inline">Keys stay in this browser only</span>
    </footer>
  );
}
