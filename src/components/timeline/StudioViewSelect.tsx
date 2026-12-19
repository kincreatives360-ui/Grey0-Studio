import { useStudioStore } from '@/store/useStudioStore';
import { GitBranch, LayoutGrid } from 'lucide-react';

export default function StudioViewSelect() {
  const view = useStudioStore((s) => s.viewMode);
  const setView = useStudioStore((s) => s.setViewMode);
  return (
    <div className="workspace-mode-tabs tl-viewport-tools" role="group" aria-label="Studio view mode">
      {([
        ['studio', 'Timeline & 3D Viewport', LayoutGrid],
        ['graph', 'Full Node Graph View', GitBranch],
      ] as const).map(([mode, label, Icon]) => <button key={mode} type="button"
        className={`workspace-mode-tab ${view === mode ? 'is-active' : ''}`}
        title={label} aria-label={label} aria-pressed={view === mode}
        onClick={() => setView(mode)}><Icon size={14} /></button>)}
    </div>
  );
}
