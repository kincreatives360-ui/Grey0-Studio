import type { StudioLayer } from './types';
import { createStudioLayer, nextStudioId } from './defaults';

export interface StudioMacro {
  id: string;
  name: string;
  createdAt: number;
  layerSnapshot: Omit<StudioLayer, 'id' | 'parentFrameId' | 'graph'>;
}

const MACRO_STORAGE_KEY = 'grey0-studio-macros-v1';

export function listStudioMacros(): StudioMacro[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MACRO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLayerAsMacro(name: string, layer: StudioLayer): StudioMacro {
  const { id: _id, parentFrameId: _pf, graph: _g, ...snapshot } = layer;
  const macro: StudioMacro = {
    id: nextStudioId('macro'),
    name: name.trim() || `${layer.name} Macro`,
    createdAt: Date.now(),
    layerSnapshot: JSON.parse(JSON.stringify(snapshot)),
  };
  const all = [macro, ...listStudioMacros()].slice(0, 60);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MACRO_STORAGE_KEY, JSON.stringify(all));
    }
  } catch { /* quota */ }
  return macro;
}

export function saveStudioMacro(macro: StudioMacro): void {
  if (!macro || typeof macro.name !== 'string' || !macro.layerSnapshot || typeof macro.layerSnapshot !== 'object') return;
  const existing = listStudioMacros().filter((m) => m.id !== macro.id);
  const next = [macro, ...existing].slice(0, 60);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MACRO_STORAGE_KEY, JSON.stringify(next));
    }
  } catch { /* quota */ }
}

export function deleteStudioMacro(macroId: string): StudioMacro[] {
  const next = listStudioMacros().filter((m) => m.id !== macroId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MACRO_STORAGE_KEY, JSON.stringify(next));
    }
  } catch { /* quota */ }
  return next;
}

export function instantiateMacroAsLayer(macro: StudioMacro): StudioLayer {
  const snap = JSON.parse(JSON.stringify(macro.layerSnapshot)) as Omit<StudioLayer, 'id' | 'parentFrameId' | 'graph'>;
  return createStudioLayer(snap.kind, macro.name, snap);
}
