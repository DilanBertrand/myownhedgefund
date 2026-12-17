/** Draggable, resizable multi-panel grid (layout saved automatically to localStorage). */
import { useEffect, useState } from 'react';
import { Responsive, WidthProvider, type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { useWorkspace } from '../store/workspace';
import { PanelFrame } from './PanelFrame';

const Grid = WidthProvider(Responsive);

export function Workspace() {
  const panels = useWorkspace((s) => s.panels);
  const layout = useWorkspace((s) => s.layout);
  const maximizedId = useWorkspace((s) => s.maximizedId);
  const setLayout = useWorkspace((s) => s.setLayout);
  const focusedId = useWorkspace((s) => s.focusedId);
  // Bring a newly opened / focused panel into view (new panels are added at the bottom).
  useEffect(() => {
    if (!focusedId) return;
    const t = setTimeout(() => document.querySelector(`[data-panel="${focusedId}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 80);
    return () => clearTimeout(t);
  }, [focusedId]);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 760);
  useEffect(() => {
    const f = () => setNarrow(window.innerWidth < 760);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  const max = panels.find((p) => p.id === maximizedId);
  if (max) return <div className="absolute inset-0 p-1"><PanelFrame panel={max} /></div>;

  if (!panels.length) {
    return (
      <div className="h-full flex items-center justify-center text-muted text-center p-6">
        <div>
          <div className="text-accent text-lg mb-2">Empty workspace</div>
          <p>Press <kbd className="px-1 border border-line rounded">Ctrl</kbd>+<kbd className="px-1 border border-line rounded">K</kbd> or <kbd className="px-1 border border-line rounded">/</kbd> and type a command, e.g. <span className="num text-zinc-200">AAPL US EQUITY GP</span>, or choose a layout from the Layouts menu.</p>
        </div>
      </div>
    );
  }

  if (narrow) {
    // Phones: simple stacked panels, no drag.
    return (
      <div className="h-full overflow-auto p-1 space-y-1">
        {panels.map((p) => <div key={p.id} data-panel={p.id} style={{ height: 420 }}><PanelFrame panel={p} /></div>)}
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto">
      <Grid
        className="layout"
        layouts={{ lg: layout }}
        breakpoints={{ lg: 0 }}
        cols={{ lg: 24 }}
        rowHeight={22}
        margin={[4, 4]}
        containerPadding={[4, 4]}
        draggableHandle=".panel-drag"
        draggableCancel="button,input,select,textarea,a"
        onLayoutChange={(l: Layout[]) => setLayout(l)}
        resizeHandles={['se', 'e', 's']}
        compactType="vertical"
      >
        {panels.map((p) => <div key={p.id} data-panel={p.id}><PanelFrame panel={p} /></div>)}
      </Grid>
    </div>
  );
}
