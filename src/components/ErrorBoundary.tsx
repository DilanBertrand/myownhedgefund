import { Component, type ReactNode } from 'react';

/** Catches crashes inside one panel so the rest of the workspace keeps working. */
export class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('Panel crashed:', this.props.label, error); }
  render() {
    if (this.state.error) {
      return (
        <div className="m-2 p-3 border border-slate-900/60 rounded text-[11px] bg-slate-950/20 space-y-1">
          <div className="text-slate-300 font-semibold">This panel hit an error{this.props.label ? ` (${this.props.label})` : ''}.</div>
          <div className="text-zinc-400 num break-words">{this.state.error.message}</div>
          <button className="text-accent hover:underline" onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      );
    }
    return this.props.children;
  }
}
