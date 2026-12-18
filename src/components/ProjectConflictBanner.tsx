import { useState } from 'react';
import { useProjectConflict } from '@/lib/projectConflict';
import { captureProjectDocument } from '@/lib/projectDocuments';
import { saveRecovery } from '@/lib/projectRecovery';
import { listProjects, writeProjectScene } from '@/lib/projects';
import { useProjectStore } from '@/store/useProjectStore';
import { writeProjectThreeD } from '@/lib/three3dPersist';
import { writeProjectStudio } from '@/lib/studioPersist';
import { writeWorkspace } from '@/lib/workspacePersist';

export default function ProjectConflictBanner() {
  const id = useProjectConflict((s) => s.projectId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!id) return null;
  const resolve = async (keep: boolean) => {
    setBusy(true);
    setError('');
    try {
      const state = useProjectStore.getState();
      const name = state.projects.find((p) => p.id === id)?.name ?? 'Project';
      const doc = captureProjectDocument(name);
      await saveRecovery(id, doc);
      if (useProjectStore.getState().activeId !== id) return;
      useProjectConflict.getState().setConflict(null);
      if (!listProjects().some((p) => p.id === id)) {
        state.reconcileExternalDeletion();
        if (keep && !useProjectStore.getState().importDocument({ ...doc, name: name + ' (recovered)' })) throw new Error('Could not restore the project.');
      } else if (keep) {
        if (!writeProjectScene(id, doc.scene) ||
          (doc.threeD && !writeProjectThreeD(id, doc.threeD)) ||
          (doc.studio && !writeProjectStudio(id, doc.studio))) throw new Error('Could not save this version.');
        if (doc.workspace) writeWorkspace(id, doc.workspace);
        state.reloadActive();
      } else state.reloadActive();
    } catch (err) {
      if (useProjectStore.getState().activeId === id) useProjectConflict.getState().setConflict(id);
      setError(err instanceof Error ? err.message : 'Could not create a recovery snapshot.');
    } finally { setBusy(false); }
  };
  return <div role="alert" className="project-conflict-banner">
    <span>Another tab changed this project. A recovery snapshot will be saved before resolving.</span>
    <button className="btn" disabled={busy} onClick={() => void resolve(true)}>Keep this version</button>
    <button className="btn" disabled={busy} onClick={() => void resolve(false)}>Load saved version</button>
    {error && <span>{error}</span>}
  </div>;
}
