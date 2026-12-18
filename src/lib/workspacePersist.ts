import { useWebStore } from '@/store/useWebStore';
import { useBoardStore } from '@/store/useBoardStore';
import { isProjectConflicted } from './projectConflict';
import { markSaveError, markSaved } from './saveStatus';

export const WORKSPACE_PREFIX = 'motion-workspace-v1:';
export function captureWorkspace() {
  const w = useWebStore.getState();
  const b = useBoardStore.getState();
  return {
    web: { source: w.source, css: w.css, layoutMode: w.layoutMode, selected: w.selected, canvas: w.canvas, hoverPause: w.hoverPause, hoverMs: w.hoverMs },
    board: { count: b.count, board: b.board, perCard: b.perCard, motionOn: b.motionOn, hoverPlay: b.hoverPlay, hoverMs: b.hoverMs, hoverScope: b.hoverScope, hoverRadius: b.hoverRadius, hoverSide: b.hoverSide, liftOn: b.liftOn, frameW: b.frameW, frameH: b.frameH },
  };
}
export type WorkspaceDocument = ReturnType<typeof captureWorkspace>;
const defaults = captureWorkspace();
let target: string | null = null;
let baseline = '';

export function readWorkspace(id: string): WorkspaceDocument | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_PREFIX + id);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<WorkspaceDocument>;
    return { web: { ...defaults.web, ...data.web }, board: { ...defaults.board, ...data.board } };
  } catch { return null; }
}
export function loadWorkspace(id: string, document = readWorkspace(id)): void {
  target = null;
  const next = document ?? defaults;
  useWebStore.setState({ ...next.web, codeOpen: true, measured: null, compileError: null });
  useBoardStore.setState(next.board);
  target = id;
  baseline = JSON.stringify(captureWorkspace());
}
export function clearWorkspaceTarget(): void { target = null; baseline = ''; }
export function isWorkspaceDirty(): boolean { return !!target && JSON.stringify(captureWorkspace()) !== baseline; }
export function flushWorkspace(): 'saved' | 'unchanged' | 'error' {
  if (!target || !isWorkspaceDirty()) return 'unchanged';
  if (isProjectConflicted(target)) { markSaveError('Resolve the project conflict before saving.', false); return 'error'; }
  try {
    const data = JSON.stringify(captureWorkspace());
    localStorage.setItem(WORKSPACE_PREFIX + target, data);
    baseline = data;
    markSaved(Date.now(), false);
    return 'saved';
  } catch {
    markSaveError('Could not save Web and Board settings.', false);
    return 'error';
  }
}
export function deleteWorkspace(id: string): void { localStorage.removeItem(WORKSPACE_PREFIX + id); }
export function writeWorkspace(id: string, data: WorkspaceDocument): void {
  localStorage.setItem(WORKSPACE_PREFIX + id, JSON.stringify(data));
}
export function startWorkspaceAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (!target || !isWorkspaceDirty() || timer) return;
    timer = setTimeout(() => { timer = undefined; flushWorkspace(); }, 500);
  };
  const a = useWebStore.subscribe(schedule);
  const b = useBoardStore.subscribe(schedule);
  return () => { a(); b(); if (timer) clearTimeout(timer); };
}
