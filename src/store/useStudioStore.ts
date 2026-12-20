import { create } from 'zustand';
import {
  createMorphBridge,
  createStudioComposition,
  createStudioLayer,
  createStudioShot,
  deconstructTemplateToShotFrame,
  instantiateMacroAsLayer,
  type StudioCameraRig,
  type StudioCardOverride,
  type StudioComposition,
  type StudioDisplacement,
  type StudioLayer,
  type StudioLayerKind,
  type StudioLightingRig,
  type StudioMacro,
  type StudioMorphBridge,
  type StudioShot,
  type StudioTransform3D,
} from '@/lib/studio';
import { createBehaviorInstance } from '@/lib/behaviors';
import { buildGraphFromLayer } from '@/lib/graph';
import { layoutDefaultsFor, type StudioLayoutId } from '@/lib/layouts';
import { addOrUpdateKeyframe, removeKeyframeById } from '@/lib/keyframeInterpolation';
import type { Bezier } from '@/lib/easing';
import type { KeyframeEasing } from '@/lib/tracks';
import type { StudioKeyframeProp } from '@/lib/studio';

export type StudioViewMode = 'studio' | 'graph';
export type StudioCameraView = 'active' | 'director';

interface StudioStoreState {
  composition: StudioComposition;
  selectedLayerId: string | null;
  selectedCardIndex: number | null;
  selectedMorphId: string | null;
  viewMode: StudioViewMode;
  cameraView: StudioCameraView;
  playbackScope: 'shot' | 'sequence';
  dofPickMode: boolean;
  graphVirtualNodes: {
    showLighting: boolean;
    showLayout: boolean;
    showCamera: boolean;
    positions: Record<string, { x: number; y: number }>;
  };

  // View controls
  setViewMode: (mode: StudioViewMode) => void;
  setCameraView: (view: StudioCameraView) => void;
  setPlaybackScope: (scope: 'shot' | 'sequence') => void;
  setDofPickMode: (active: boolean) => void;
  setGraphVirtualFlag: (key: 'showLighting' | 'showLayout' | 'showCamera', value: boolean) => void;
  setGraphVirtualPos: (nodeId: string, pos: { x: number; y: number }) => void;
  clearGraphVirtualPositions: () => void;

  // Shot management
  addShot: (name?: string) => string;
  selectShot: (shotId: string) => void;
  removeShot: (shotId: string) => void;
  updateShotCamera: (shotId: string, patch: Partial<StudioCameraRig>) => void;
  updateShotLighting: (shotId: string, patch: Partial<StudioLightingRig>) => void;
  setShotDuration: (shotId: string, durationSec: number) => void;
  duplicateShot: (shotId: string) => string;
  reorderShots: (fromIndex: number, toIndex: number) => void;
  trimShot: (shotId: string, inSec: number, outSec: number) => void;
  resetShotTrim: (shotId: string) => void;

  // Morph bridges
  upsertMorphBridge: (fromShotId: string, toShotId: string, patch?: Partial<StudioMorphBridge>) => string;
  applyBridgeToAll: (patch: Partial<StudioMorphBridge>) => void;
  removeMorphBridge: (morphId: string) => void;
  selectMorph: (morphId: string | null) => void;

  // Layer & Template management inside active shot
  addLayer: (kind: StudioLayerKind, name?: string, patch?: Partial<StudioLayer>) => string;
  removeLayer: (layerId: string) => void;
  selectLayer: (layerId: string | null, cardIndex?: number | null) => void;
  updateLayer: (layerId: string, patch: Partial<StudioLayer>) => void;
  updateLayerTransform: (layerId: string, patch: Partial<StudioTransform3D>) => void;
  updateLayerDisplacement: (layerId: string, patch: Partial<StudioDisplacement>) => void;
  loadTemplateIntoActiveShot: (templateId: string, overrideValues?: Record<string, any>) => string;
  loadMacroIntoActiveShot: (macro: StudioMacro) => string;
  moveGraphNode: (layerId: string, nodeId: string, x: number, y: number) => void;
  addCustomGraphNode: (
    layerId: string,
    nodeType: string,
    label: string,
    params?: Record<string, any>,
    x?: number,
    y?: number,
  ) => string;
  removeCustomGraphNode: (layerId: string, nodeId: string) => void;
  toggleCustomGraphNode: (layerId: string, nodeId: string) => void;
  updateCustomGraphNodeParam: (layerId: string, nodeId: string, key: string, value: any) => void;
  connectGraphNodes: (
    layerId: string,
    fromNodeId: string,
    fromPortId: string,
    toNodeId: string,
    toPortId: string,
  ) => void;
  disconnectGraphEdge: (layerId: string, edgeId: string) => void;
  autoLayoutGraph: (layerId: string) => void;

  // Per-card overrides & detaching inside a Card Array
  updateCardOverride: (layerId: string, cardIndex: number, patch: Partial<StudioCardOverride>) => void;
  resetCardOverride: (layerId: string, cardIndex: number) => void;
  detachCardFromArray: (layerId: string, cardIndex: number) => void;
  addBehaviorToCard: (layerId: string, cardIndex: number, behaviorId: string) => string | null;
  updateCardBehaviorParam: (layerId: string, cardIndex: number, instanceId: string, key: string, value: any) => void;
  toggleCardBehavior: (layerId: string, cardIndex: number, instanceId: string) => void;
  removeCardBehavior: (layerId: string, cardIndex: number, instanceId: string) => void;

  // Procedural Layout controls for Card Arrays
  setLayerLayout: (layerId: string, layoutId: StudioLayoutId) => void;
  updateLayerLayoutParam: (layerId: string, key: string, value: any) => void;

  // Modular '+' Behavior stack (auto-syncs layer NodeGraph)
  addBehaviorToLayer: (layerId: string, behaviorId: string, initialValues?: Record<string, any>) => string | null;
  updateBehaviorParam: (layerId: string, instanceId: string, key: string, value: any) => void;
  toggleBehavior: (layerId: string, instanceId: string) => void;
  removeBehaviorFromLayer: (layerId: string, instanceId: string) => void;

  // Layer & Camera Keyframes & Curves
  setLayerKeyframe: (
    layerId: string,
    prop: StudioKeyframeProp | string,
    frame: number,
    value: number,
    easing?: KeyframeEasing,
    bezier?: Bezier,
  ) => void;
  removeLayerKeyframe: (layerId: string, prop: StudioKeyframeProp | string, keyframeId: string) => void;
  updateLayerKeyframeCurve: (
    layerId: string,
    prop: StudioKeyframeProp | string,
    keyframeId: string,
    easing: KeyframeEasing,
    bezier?: Bezier,
  ) => void;
  setShotCameraKeyframe: (
    shotId: string,
    prop: string,
    frame: number,
    value: number,
    easing?: KeyframeEasing,
    bezier?: Bezier,
  ) => void;
  removeShotCameraKeyframe: (shotId: string, prop: string, keyframeId: string) => void;

  // Reset & Archive Load
  loadComposition: (comp: StudioComposition) => void;
  resetStudio: () => void;
}

function mapActiveShot(
  comp: StudioComposition,
  updater: (shot: StudioShot) => StudioShot,
): StudioComposition {
  return {
    ...comp,
    shots: comp.shots.map((s) => (s.id === comp.activeShotId ? updater(s) : s)),
  };
}

function mapLayerInShot(
  shot: StudioShot,
  layerId: string,
  updater: (layer: StudioLayer) => StudioLayer,
): StudioShot {
  return {
    ...shot,
    layers: shot.layers.map((l) => {
      if (l.id !== layerId) return l;
      const next = updater(l);
      return { ...next, graph: buildGraphFromLayer(next, l.graph) };
    }),
  };
}

export const useStudioStore = create<StudioStoreState>((set, get) => ({
  composition: createStudioComposition(),
  selectedLayerId: null,
  selectedCardIndex: null,
  selectedMorphId: null,
  viewMode: 'studio',
  cameraView: 'active',
  playbackScope: 'shot',
  dofPickMode: false,
  graphVirtualNodes: {
    showLighting: false,
    showLayout: false,
    showCamera: false,
    positions: {},
  },

  setViewMode: (viewMode) => set({ viewMode }),
  setCameraView: (cameraView) => set({ cameraView }),
  setPlaybackScope: (playbackScope) => set({ playbackScope }),
  setDofPickMode: (dofPickMode) => set({ dofPickMode }),
  setGraphVirtualFlag: (key, value) =>
    set((s) => ({ graphVirtualNodes: { ...s.graphVirtualNodes, [key]: value } })),
  setGraphVirtualPos: (nodeId, pos) =>
    set((s) => ({
      graphVirtualNodes: {
        ...s.graphVirtualNodes,
        positions: { ...s.graphVirtualNodes.positions, [nodeId]: pos },
      },
    })),
  clearGraphVirtualPositions: () =>
    set((s) => ({ graphVirtualNodes: { ...s.graphVirtualNodes, positions: {} } })),

  addShot: (name) => {
    const comp = get().composition;
    const shot = createStudioShot(name ?? `Shot ${comp.shots.length + 1}`);
    set({
      composition: {
        ...comp,
        shots: [...comp.shots, shot],
        activeShotId: shot.id,
      },
      selectedLayerId: null,
      selectedCardIndex: null,
      selectedMorphId: null,
    });
    return shot.id;
  },

  selectShot: (shotId) => {
    const comp = get().composition;
    const shot = comp.shots.find((s) => s.id === shotId);
    if (!shot) return;
    set({
      composition: { ...comp, activeShotId: shot.id },
      selectedLayerId: shot.activeLayerId ?? shot.layers[0]?.id ?? null,
      selectedCardIndex: null,
      selectedMorphId: null,
    });
  },

  removeShot: (shotId) => {
    const comp = get().composition;
    if (comp.shots.length <= 1) return;
    const shots = comp.shots.filter((s) => s.id !== shotId);
    const morphs = comp.morphs.filter((m) => m.fromShotId !== shotId && m.toShotId !== shotId);
    const nextActive = comp.activeShotId === shotId ? shots[0].id : comp.activeShotId;
    const activeShot = shots.find((s) => s.id === nextActive);
    set({
      composition: { ...comp, shots, morphs, activeShotId: nextActive },
      selectedLayerId: activeShot?.activeLayerId ?? activeShot?.layers[0]?.id ?? null,
      selectedCardIndex: null,
      selectedMorphId: null,
    });
  },

  updateShotCamera: (shotId, patch) =>
    set((s) => ({
      composition: {
        ...s.composition,
        shots: s.composition.shots.map((sh) =>
          sh.id === shotId ? { ...sh, camera: { ...sh.camera, ...patch } } : sh,
        ),
      },
    })),

  updateShotLighting: (shotId, patch) =>
    set((s) => ({
      composition: {
        ...s.composition,
        shots: s.composition.shots.map((sh) =>
          sh.id === shotId ? { ...sh, lighting: { ...sh.lighting, ...patch } } : sh,
        ),
      },
    })),

  setShotDuration: (shotId, durationSec) =>
    set((s) => ({
      composition: {
        ...s.composition,
        shots: s.composition.shots.map((sh) =>
          sh.id === shotId ? { ...sh, durationSec: Math.max(0.5, durationSec) } : sh,
        ),
      },
    })),

  duplicateShot: (shotId) => {
    const comp = get().composition;
    const idx = comp.shots.findIndex((sh) => sh.id === shotId);
    const src = idx >= 0 ? comp.shots[idx] : comp.shots[0];
    if (!src) return '';
    const clone: StudioShot = structuredClone(src);
    clone.id = `shot_${Date.now().toString(36)}_${comp.shots.length}`;
    clone.name = `${src.name} Copy`;
    const activeLayerIdx = src.activeLayerId ? src.layers.findIndex((l) => l.id === src.activeLayerId) : -1;
    clone.layers = clone.layers.map((l, i) => ({ ...l, id: `${clone.id}_layer_${i}` }));
    clone.activeLayerId = activeLayerIdx >= 0 ? (clone.layers[activeLayerIdx]?.id ?? null) : (clone.layers[0]?.id ?? null);
    const nextShots = comp.shots.slice();
    nextShots.splice(Math.max(0, idx + 1), 0, clone);
    set({
      composition: { ...comp, shots: nextShots, activeShotId: clone.id },
      selectedLayerId: null,
      selectedCardIndex: null,
      selectedMorphId: null,
    });
    return clone.id;
  },

  reorderShots: (fromIndex, toIndex) =>
    set((s) => {
      const shots = s.composition.shots.slice();
      if (fromIndex < 0 || fromIndex >= shots.length || toIndex < 0 || toIndex >= shots.length || fromIndex === toIndex) {
        return s;
      }
      const [moved] = shots.splice(fromIndex, 1);
      shots.splice(toIndex, 0, moved);
      return { composition: { ...s.composition, shots } };
    }),

  trimShot: (shotId, inSec, outSec) =>
    set((s) => ({
      composition: {
        ...s.composition,
        shots: s.composition.shots.map((sh) => {
          if (sh.id !== shotId) return sh;
          const clampedIn = Math.max(0, Math.min(sh.durationSec - 0.25, inSec));
          const clampedOut = Math.max(clampedIn + 0.25, Math.min(sh.durationSec, outSec));
          return { ...sh, inSec: clampedIn, outSec: clampedOut };
        }),
      },
    })),

  resetShotTrim: (shotId) =>
    set((s) => ({
      composition: {
        ...s.composition,
        shots: s.composition.shots.map((sh) =>
          sh.id === shotId ? { ...sh, inSec: undefined, outSec: undefined } : sh,
        ),
      },
    })),

  applyBridgeToAll: (patch) =>
    set((s) => {
      const shots = s.composition.shots;
      if (shots.length < 2) return {};
      const nextMorphs = [...s.composition.morphs];
      for (let i = 0; i < shots.length; i++) {
        const from = shots[i];
        const to = shots[(i + 1) % shots.length];
        const existingIdx = nextMorphs.findIndex((m) => m.fromShotId === from.id && m.toShotId === to.id);
        if (existingIdx >= 0) {
          nextMorphs[existingIdx] = { ...nextMorphs[existingIdx], ...patch };
        } else {
          nextMorphs.push(createMorphBridge(from.id, to.id, patch));
        }
      }
      return { composition: { ...s.composition, morphs: nextMorphs } };
    }),

  upsertMorphBridge: (fromShotId, toShotId, patch) => {
    const comp = get().composition;
    const existing = comp.morphs.find((m) => m.fromShotId === fromShotId && m.toShotId === toShotId);
    if (existing) {
      const updated = { ...existing, ...(patch ?? {}) };
      set({
        composition: {
          ...comp,
          morphs: comp.morphs.map((m) => (m.id === existing.id ? updated : m)),
        },
        selectedMorphId: existing.id,
      });
      return existing.id;
    }
    const bridge = createMorphBridge(fromShotId, toShotId, patch);
    set({
      composition: { ...comp, morphs: [...comp.morphs, bridge] },
      selectedMorphId: bridge.id,
    });
    return bridge.id;
  },

  removeMorphBridge: (morphId) =>
    set((s) => ({
      composition: {
        ...s.composition,
        morphs: s.composition.morphs.filter((m) => m.id !== morphId),
      },
      selectedMorphId: s.selectedMorphId === morphId ? null : s.selectedMorphId,
    })),

  selectMorph: (selectedMorphId) => set({ selectedMorphId }),

  addLayer: (kind, name, patch) => {
    const labelMap: Record<StudioLayerKind, string> = {
      'card-array': 'Card Array',
      media: 'Media',
      text: 'Text',
      shape: 'Shape',
      model3d: '3D Model',
      camera: 'Camera',
      light: 'Light',
      adjustment: 'Adjustment',
    };
    const raw = createStudioLayer(kind, name ?? labelMap[kind], patch);
    const layer: StudioLayer = { ...raw, graph: buildGraphFromLayer(raw) };
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: [...shot.layers, layer],
        activeLayerId: layer.id,
      })),
      selectedLayerId: layer.id,
      selectedCardIndex: null,
      selectedMorphId: null,
    }));
    return layer.id;
  },

  removeLayer: (layerId) =>
    set((s) => {
      let nextSelected: string | null = s.selectedLayerId;
      const composition = mapActiveShot(s.composition, (shot) => {
        const layers = shot.layers.filter((l) => l.id !== layerId);
        const activeLayerId =
          shot.activeLayerId === layerId ? (layers[layers.length - 1]?.id ?? null) : shot.activeLayerId;
        if (s.selectedLayerId === layerId) nextSelected = activeLayerId;
        return { ...shot, layers, activeLayerId };
      });
      return {
        composition,
        selectedLayerId: nextSelected,
        selectedCardIndex: s.selectedLayerId === layerId ? null : s.selectedCardIndex,
      };
    }),

  selectLayer: (layerId, cardIndex = null) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        activeLayerId: layerId,
      })),
      selectedLayerId: layerId,
      selectedCardIndex: cardIndex,
      selectedMorphId: null,
    })),

  updateLayer: (layerId, patch) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({ ...l, ...patch })),
      ),
    })),

  updateLayerTransform: (layerId, patch) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          transform: { ...l.transform, ...patch },
        })),
      ),
    })),

  updateLayerDisplacement: (layerId, patch) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          displacement: { x: 0, y: 0, z: 0, spread: 1, twist: 0, ...(l.displacement ?? {}), ...patch },
        })),
      ),
    })),

  loadTemplateIntoActiveShot: (templateId, overrideValues) => {
    const comp = get().composition;
    const deconstructed = deconstructTemplateToShotFrame(templateId, overrideValues, {
      width: comp.width,
      height: comp.height,
    });
    const layersWithGraphs = deconstructed.layers.map((l) => ({
      ...l,
      graph: buildGraphFromLayer(l),
    }));
    set({
      composition: mapActiveShot(comp, (shot) => ({
        ...shot,
        frames: [...shot.frames, deconstructed.frame],
        layers: [...shot.layers, ...layersWithGraphs],
        activeLayerId: deconstructed.primaryLayerId,
      })),
      selectedLayerId: deconstructed.primaryLayerId,
      selectedCardIndex: null,
      selectedMorphId: null,
    });
    return deconstructed.primaryLayerId;
  },

  updateCardOverride: (layerId, cardIndex, patch) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          const prev = l.cardOverrides?.[cardIndex] ?? { index: cardIndex };
          return {
            ...l,
            cardOverrides: {
              ...(l.cardOverrides ?? {}),
              [cardIndex]: { ...prev, ...patch, index: cardIndex },
            },
          };
        }),
      ),
    })),

  detachCardFromArray: (layerId, cardIndex) => {
    get().updateCardOverride(layerId, cardIndex, { detached: true });
  },

  resetCardOverride: (layerId, cardIndex) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          if (!l.cardOverrides) return l;
          const next = { ...l.cardOverrides };
          delete next[cardIndex];
          return { ...l, cardOverrides: next };
        }),
      ),
    })),

  addBehaviorToCard: (layerId, cardIndex, behaviorId) => {
    const inst = createBehaviorInstance(behaviorId);
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          const prev = l.cardOverrides?.[cardIndex] ?? { index: cardIndex };
          return {
            ...l,
            cardOverrides: {
              ...(l.cardOverrides ?? {}),
              [cardIndex]: { ...prev, index: cardIndex, behaviors: [...(prev.behaviors ?? []), inst] },
            },
          };
        }),
      ),
    }));
    return inst.instanceId;
  },

  updateCardBehaviorParam: (layerId, cardIndex, instanceId, key, value) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          const prev = l.cardOverrides?.[cardIndex];
          if (!prev?.behaviors) return l;
          return {
            ...l,
            cardOverrides: {
              ...(l.cardOverrides ?? {}),
              [cardIndex]: {
                ...prev,
                behaviors: prev.behaviors.map((b) =>
                  b.instanceId === instanceId ? { ...b, values: { ...b.values, [key]: value } } : b,
                ),
              },
            },
          };
        }),
      ),
    })),

  toggleCardBehavior: (layerId, cardIndex, instanceId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          const prev = l.cardOverrides?.[cardIndex];
          if (!prev?.behaviors) return l;
          return {
            ...l,
            cardOverrides: {
              ...(l.cardOverrides ?? {}),
              [cardIndex]: {
                ...prev,
                behaviors: prev.behaviors.map((b) =>
                  b.instanceId === instanceId ? { ...b, enabled: !b.enabled } : b,
                ),
              },
            },
          };
        }),
      ),
    })),

  removeCardBehavior: (layerId, cardIndex, instanceId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          const prev = l.cardOverrides?.[cardIndex];
          if (!prev?.behaviors) return l;
          return {
            ...l,
            cardOverrides: {
              ...(l.cardOverrides ?? {}),
              [cardIndex]: {
                ...prev,
                behaviors: prev.behaviors.filter((b) => b.instanceId !== instanceId),
              },
            },
          };
        }),
      ),
    })),

  setLayerLayout: (layerId, layoutId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          templateId: undefined,
          templateValues: undefined,
          layoutId,
          layoutValues: layoutDefaultsFor(layoutId),
        })),
      ),
    })),

  updateLayerLayoutParam: (layerId, key, value) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          layoutValues: { ...(l.layoutValues ?? {}), [key]: value },
        })),
      ),
    })),

  addBehaviorToLayer: (layerId, behaviorId, initialValues) => {
    const inst = createBehaviorInstance(behaviorId, initialValues);
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          behaviors: [...l.behaviors, inst],
        })),
      ),
    }));
    return inst.instanceId;
  },

  updateBehaviorParam: (layerId, instanceId, key, value) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          behaviors: l.behaviors.map((b) =>
            b.instanceId === instanceId ? { ...b, values: { ...b.values, [key]: value } } : b,
          ),
        })),
      ),
    })),

  toggleBehavior: (layerId, instanceId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          behaviors: l.behaviors.map((b) =>
            b.instanceId === instanceId ? { ...b, enabled: !b.enabled } : b,
          ),
        })),
      ),
    })),

  removeBehaviorFromLayer: (layerId, instanceId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          behaviors: l.behaviors.filter((b) => b.instanceId !== instanceId),
        })),
      ),
    })),

  setLayerKeyframe: (layerId, prop, frame, value, easing = 'easeInOut', bezier) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => ({
          ...l,
          keyframes: {
            ...(l.keyframes ?? {}),
            [prop]: addOrUpdateKeyframe(l.keyframes?.[prop], Math.round(frame), value, easing, bezier),
          },
        })),
      ),
    })),

  removeLayerKeyframe: (layerId, prop, keyframeId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          const next = removeKeyframeById(l.keyframes?.[prop], keyframeId);
          const nextKeyframes = { ...(l.keyframes ?? {}) };
          if (next.length === 0) delete nextKeyframes[prop];
          else nextKeyframes[prop] = next;
          return {
            ...l,
            keyframes: nextKeyframes,
          };
        }),
      ),
    })),

  updateLayerKeyframeCurve: (layerId, prop, keyframeId, easing, bezier) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) =>
        mapLayerInShot(shot, layerId, (l) => {
          const list = l.keyframes?.[prop];
          if (!list) return l;
          return {
            ...l,
            keyframes: {
              ...(l.keyframes ?? {}),
              [prop]: list.map((k) => (k.id === keyframeId ? { ...k, easing, bezier } : k)),
            },
          };
        }),
      ),
    })),

  setShotCameraKeyframe: (shotId, prop, frame, value, easing = 'easeInOut', bezier) =>
    set((s) => ({
      composition: {
        ...s.composition,
        shots: s.composition.shots.map((sh) =>
          sh.id !== shotId
            ? sh
            : {
                ...sh,
                cameraKeyframes: {
                  ...(sh.cameraKeyframes ?? {}),
                  [prop]: addOrUpdateKeyframe(sh.cameraKeyframes?.[prop], Math.round(frame), value, easing, bezier),
                },
              },
        ),
      },
    })),

  removeShotCameraKeyframe: (shotId, prop, keyframeId) =>
    set((s) => ({
      composition: {
        ...s.composition,
        shots: s.composition.shots.map((sh) => {
          if (sh.id !== shotId) return sh;
          const next = removeKeyframeById(sh.cameraKeyframes?.[prop], keyframeId);
          const nextCameraKeyframes = { ...(sh.cameraKeyframes ?? {}) };
          if (next.length === 0) delete nextCameraKeyframes[prop];
          else nextCameraKeyframes[prop] = next;
          return {
            ...sh,
            cameraKeyframes: nextCameraKeyframes,
          };
        }),
      },
    })),

  loadComposition: (comp) => {
    const firstShot = comp.shots.find((sh) => sh.id === comp.activeShotId) ?? comp.shots[0];
    set({
      composition: comp,
      selectedLayerId: firstShot?.activeLayerId ?? firstShot?.layers[0]?.id ?? null,
      selectedCardIndex: null,
      selectedMorphId: null,
    });
  },

  resetStudio: () =>
    set({
      composition: createStudioComposition(),
      selectedLayerId: null,
      selectedCardIndex: null,
      selectedMorphId: null,
      viewMode: 'studio',
      cameraView: 'active',
    }),

  loadMacroIntoActiveShot: (macro) => {
    const raw = instantiateMacroAsLayer(macro);
    const layer: StudioLayer = { ...raw, graph: buildGraphFromLayer(raw) };
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: [...shot.layers, layer],
        activeLayerId: layer.id,
      })),
      selectedLayerId: layer.id,
      selectedCardIndex: null,
      selectedMorphId: null,
    }));
    return layer.id;
  },

  moveGraphNode: (layerId, nodeId, x, y) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          return {
            ...l,
            graph: {
              ...graph,
              nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, x: Math.round(x), y: Math.round(y) } : n)),
            },
          };
        }),
      })),
    })),

  addCustomGraphNode: (layerId, nodeType, label, params = {}, x, y) => {
    const uid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    const nodeId = `node_${nodeType}_${uid}`;
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          const customCount = graph.nodes.filter((n) => n.id.startsWith('node_')).length;
          const nx = x ?? 80 + (customCount % 3) * 240;
          const ny = y ?? 270 + Math.floor(customCount / 3) * 140;
          return {
            ...l,
            graph: {
              ...graph,
              nodes: [
                ...graph.nodes,
                { id: nodeId, type: nodeType, label, x: Math.round(nx), y: Math.round(ny), enabled: true, params: { ...params } },
              ],
            },
          };
        }),
      })),
    }));
    return nodeId;
  },

  removeCustomGraphNode: (layerId, nodeId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          return {
            ...l,
            graph: {
              ...graph,
              nodes: graph.nodes.filter((n) => n.id !== nodeId),
              edges: graph.edges.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId),
            },
          };
        }),
      })),
    })),

  toggleCustomGraphNode: (layerId, nodeId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          return {
            ...l,
            graph: {
              ...graph,
              nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, enabled: n.enabled === false } : n)),
            },
          };
        }),
      })),
    })),

  updateCustomGraphNodeParam: (layerId, nodeId, key, value) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          return {
            ...l,
            graph: {
              ...graph,
              nodes: graph.nodes.map((n) =>
                n.id === nodeId ? { ...n, params: { ...(n.params ?? {}), [key]: value } } : n,
              ),
            },
          };
        }),
      })),
    })),

  connectGraphNodes: (layerId, fromNodeId, fromPortId, toNodeId, toPortId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          if (fromNodeId === toNodeId) return l;
          const dup = graph.edges.some(
            (e) =>
              e.fromNodeId === fromNodeId &&
              e.fromPortId === fromPortId &&
              e.toNodeId === toNodeId &&
              e.toPortId === toPortId,
          );
          if (dup) return l;
          // Replace any existing wire feeding the same target input port
          const filtered = graph.edges.filter((e) => !(e.toNodeId === toNodeId && e.toPortId === toPortId));
          const edgeId = `edge_${fromNodeId}_${fromPortId}_${toNodeId}_${toPortId}`;
          return {
            ...l,
            graph: {
              ...graph,
              edges: [...filtered, { id: edgeId, fromNodeId, fromPortId, toNodeId, toPortId }],
            },
          };
        }),
      })),
    })),

  disconnectGraphEdge: (layerId, edgeId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          return {
            ...l,
            graph: {
              ...graph,
              edges: graph.edges.filter((e) => e.id !== edgeId),
            },
          };
        }),
      })),
    })),

  autoLayoutGraph: (layerId) =>
    set((s) => ({
      composition: mapActiveShot(s.composition, (shot) => ({
        ...shot,
        layers: shot.layers.map((l) => {
          if (l.id !== layerId) return l;
          const graph = l.graph ?? buildGraphFromLayer(l);
          let mainX = 48;
          let auxX = 48;
          const nodes = graph.nodes.map((n) => {
            if (n.type === 'transform3d' || n.type === 'behavior' || n.type === 'poseOutput') {
              const next = { ...n, x: mainX, y: 40 };
              mainX += 260;
              return next;
            }
            const next = { ...n, x: auxX, y: 240 };
            auxX += 240;
            return next;
          });
          return { ...l, graph: { ...graph, nodes } };
        }),
      })),
    })),
}));
