import { useStudioStore } from '@/store/useStudioStore';
import { Columns2, GitBranch, LayoutGrid } from 'lucide-react';

export default function StudioViewSelect() {
  const view = useStudioStore((s) => s.viewMode);
  const setView = useStudioStore((s) => s.setViewMode);
  return (
    <div className="workspace-mode-tabs tl-viewport-tools" role="group" aria-label="Studio view mode">
      {([
        ['studio', '3D Studio Viewport', LayoutGrid],
        ['split', 'Split Viewport and Node Graph', Columns2],
        ['graph', 'Node Graph View', GitBranch],
      ] as const).map(([mode, label, Icon]) => <button key={mode} type="button"
        className={`workspace-mode-tab ${view === mode ? 'is-active' : ''}`}
        title={label} aria-label={label} aria-pressed={view === mode}
        onClick={() => setView(mode)}><Icon size={14} /></button>)}
    </div>
  );
}
