import { create } from 'zustand';
import { createGradientSpec, fillPatchForGradient, normalizeGradientSpec, type GradientSpec } from '@/lib/gradient';
import { isMediaReferencedInHistory } from './useHistoryStore';

// Model transform — cross-effect (applies to the 3D object itself, not the
// ASCII look). The effect reads this live and drives a pivot around the model.
export interface ModelState {
  scale: number;        // user multiplier over the auto-fit scale
  rotX: number;         // extra rotation (radians)
  rotY: number;
  rotZ: number;
  offsetX: number;      // manual world-space nudge (align the model by hand)
  offsetY: number;
  offsetZ: number;
  url: string | null;   // custom .glb object-URL (null = bundled default)
  name: string | null;  // uploaded file name (for the UI)
  centerNonce: number;  // bump → effect recentres the camera
}

// 3D-mode state: active effect + its live params + the model transform.
export interface ThreeDState {
  effectId: string;
  params: Record<string, Record<string, any>>;
  models: Record<string, ModelState>;
  // per-part colouring — generic across any GLB
  parts: string[];                        // detected colourable group keys
  partFills: Record<string, FillSpec>;    // key → fill (absent = original)
  selectedPart: string | null;            // click-to-pick selection
  bgFill: FillSpec;                        // stage background — same FillSpec pattern
  bgTexAmount: number;                     // paint-stroke texture on the background (0..100)
  bgTexScale: number;                      // background texture tiling
  sunIntensity: number;                    // warm midday sun overlay on top of everything (0..100)
  sunShadow: number;                       // directional sun that casts model shadow on the wall (0..100)
  sunMask: string | null;                  // alpha mask (e.g. window) — sun shows only inside it
  sunMaskScale: number;                     // window gobo size (0..100)
  sunMaskOffsetX: number;                   // window gobo offset (-100..100)
  sunMaskOffsetY: number;
  setEffect: (id: string) => void;
  setParam: (effectId: string, key: string, value: any) => void;
  resetEffectSettings: (effectId: string) => void;
  setModelScale: (v: number) => void;
  nudgeRot: (dx: number, dy: number) => void;
  setModelOffset: (x: number, y: number) => void;
  setModelDepth: (z: number) => void;
  setModelRotation: (x: number, y: number, z: number) => void;
  centerModel: (x?: number, y?: number) => void;
  setModelUrl: (url: string | null, name: string | null) => void;
  // Apply a persisted 3D slice (see lib/three3dPersist).
  hydrate3D: (partial: Partial<ThreeDState>) => void;
  // Back to the app's own defaults — what a brand-new project starts from.
  reset3D: () => void;
  setParts: (keys: string[]) => void;             // reported by the effect on load
  setPartFill: (key: string, patch: Partial<FillSpec>) => void;
  clearPartFill: (key: string) => void;
  selectPart: (key: string | null) => void;
  setBgFill: (patch: Partial<FillSpec>) => void;
  setBgTexAmount: (v: number) => void;
  setBgTexScale: (v: number) => void;
  setSunIntensity: (v: number) => void;
  setSunShadow: (v: number) => void;
  setSunMask: (url: string | null) => void;
  setSunMaskScale: (v: number) => void;
  setSunMaskOffset: (x: number, y: number) => void;
}

// A part's fill: solid, or a two-colour gradient (linear along Y bottom→top,
// or radial centre→edge). c1 = start/centre, c2 = end/edge.
export interface FillSpec {
  type: 'solid' | 'linear' | 'radial' | 'transparent';
  c1: string;
  c2: string;
  gradient?: GradientSpec;
  alpha?: number;
}

const DEF_FILL: FillSpec = { type: 'solid', c1: '#cccccc', c2: '#ffffff' };

function migrateFill(fill: FillSpec | null | undefined): FillSpec {
  if (!fill || typeof fill !== 'object') return { ...DEF_FILL };
  if (fill.type === 'solid' || fill.type === 'transparent') return { ...fill };
  const gradient = normalizeGradientSpec(fill.gradient, fill.c1, fill.c2, fill.type);
  return { ...fill, ...fillPatchForGradient(gradient), type: gradient.shape === 'radial' || gradient.shape === 'twin-radial' ? 'radial' : 'linear' };
}

// Nice out-of-the-box fills for the bundled dayse groups (generic keys, still
// applied only when those groups are present — other models fall back to none).
const DEFAULT_FILLS: Record<string, FillSpec> = {
  Cube: { type: 'radial', c1: '#f4d21c', c2: '#e88a2a', gradient: createGradientSpec('#f4d21c', '#e88a2a', 'radial') },
  Cylinder: { type: 'linear', c1: '#1c5622', c2: '#63c24c', gradient: createGradientSpec('#1c5622', '#63c24c') },
  Plane: { type: 'linear', c1: '#ffffff', c2: '#9a9a9a', gradient: createGradientSpec('#ffffff', '#9a9a9a') },
};

// Default nudge that centres the bundled dayse model in the stage.
const DEF_OFFSET = { x: -0.8, y: 0.7 };
const MODEL_DEFAULT: ModelState = { scale: 0.7, rotX: 0, rotY: 0, rotZ: 0, offsetX: DEF_OFFSET.x, offsetY: DEF_OFFSET.y, offsetZ: 0, url: null, name: null, centerNonce: 0 };

export function defaultModelFor(_effectId?: string): ModelState {
  return { ...MODEL_DEFAULT };
}

// The active effect's model, seeded on first touch so a newly registered
// effect never reads undefined.
function modelOf(s: { effectId: string; models: Record<string, ModelState> }): ModelState {
  return s.models[s.effectId] ?? defaultModelFor(s.effectId);
}
function patchModel(
  s: { effectId: string; models: Record<string, ModelState> },
  patch: Partial<ModelState>,
) {
  return { models: { ...s.models, [s.effectId]: { ...modelOf(s), ...patch } } };
}

// Everything in this store that is DOCUMENT rather than behaviour. Named so the
// keys that are neither state nor document — the actions — stay out.
type ThreeDDoc = Omit<ThreeDState, {
  [K in keyof ThreeDState]: ThreeDState[K] extends (...args: any[]) => any ? K : never;
}[keyof ThreeDState]>;

/**
 * The store's starting values, defined OUTSIDE create() for the same reason
 * useSceneStore's initialSceneState() is: "new project" has to restore exactly
 * this, and one definition is what stops the app's defaults and a new project's
 * defaults from drifting apart.
 */
function initial3DState(): ThreeDDoc {
  return {
    effectId: 'cartoon',
    // Only user overrides live here; schema defaults are merged at read time
    // (Effect3DControls / ThreeStage3D / the effect init). Keeps loads always
    // matching the current schema defaults — no stale one-time seed.
    params: {},
    models: { cartoon: { ...MODEL_DEFAULT } },
    parts: [],
    partFills: {},
    selectedPart: null,
    bgFill: {
      type: 'solid', c1: '#ffffff', c2: '#ffffff',
      gradient: createGradientSpec('#ffffff', '#ffffff'),
    },
    bgTexAmount: 32,
    bgTexScale: 4.1,
    sunIntensity: 85,
    sunShadow: 0,
    sunMask: '/3d/textures/window.png',
    sunMaskScale: 46,
    sunMaskOffsetX: 0,
    sunMaskOffsetY: -2,
  };
}

export const use3DStore = create<ThreeDState>((set) => ({
  ...initial3DState(),
  setEffect: (effectId) => set({ effectId }),
  setParam: (effectId, key, value) =>
    set((s) => ({
      params: { ...s.params, [effectId]: { ...(s.params[effectId] ?? {}), [key]: value } },
    })),
  resetEffectSettings: (effectId) => set((s) => {
    const params = { ...s.params };
    delete params[effectId];
    const current = s.models[effectId] ?? defaultModelFor(effectId);
    const baseline = defaultModelFor(effectId);
    return {
      params,
      models: {
        ...s.models,
        [effectId]: {
          ...baseline,
          url: current.url,
          name: current.name,
          centerNonce: current.centerNonce + 1,
        },
      },
      partFills: {},
      selectedPart: null,
    };
  }),
  setModelScale: (v) => set((s) => patchModel(s, { scale: v })),
  nudgeRot: (dx, dy) => set((s) => {
    const m = modelOf(s);
    return patchModel(s, { rotX: m.rotX + dx, rotY: m.rotY + dy });
  }),
  setModelOffset: (x, y) => set((s) => patchModel(s, { offsetX: x, offsetY: y })),
  setModelDepth: (z) => set((s) => patchModel(s, { offsetZ: z })),
  setModelRotation: (x, y, z) => set((s) => patchModel(s, { rotX: x, rotY: y, rotZ: z })),
  centerModel: (x, y) => set((s) => {
    const m = modelOf(s);
    const d = defaultModelFor(s.effectId);
    return patchModel(s, {
      rotX: 0, rotY: 0, rotZ: 0,
      offsetX: x ?? d.offsetX, offsetY: y ?? d.offsetY, offsetZ: d.offsetZ,
      centerNonce: m.centerNonce + 1,
    });
  }),
  setModelUrl: (url, name) => set((s) => {
    const prev = modelOf(s).url;
    if (prev?.startsWith('blob:') && prev !== url) {
      const shared = Object.entries(s.models).some(([k, m]) => k !== s.effectId && m?.url === prev);
      if (!shared && !isMediaReferencedInHistory(null, prev)) {
        try { URL.revokeObjectURL(prev); } catch {}
      }
    }
    return patchModel(s, { url, name });
  }),

  // Applied when a project opens. `parts` and `selectedPart` are deliberately
  // not restored: the effect reports its own colourable groups on load, and a
  // click-selection is session state, not a document.
  hydrate3D: (partial) => set((s) => {
    // Revoke any blob URLs being replaced so project switches / multi-tab sync don't leak them.
    if (partial.models) {
      const nextUrls = new Set(Object.values(partial.models).map((m) => m?.url).filter(Boolean));
      for (const m of Object.values(s.models)) {
        if (m?.url?.startsWith('blob:') && !nextUrls.has(m.url) && !isMediaReferencedInHistory(null, m.url)) {
          try { URL.revokeObjectURL(m.url); } catch {}
        }
      }
    }
    if ('sunMask' in partial && s.sunMask?.startsWith('blob:') && s.sunMask !== partial.sunMask && !isMediaReferencedInHistory(null, s.sunMask)) {
      try { URL.revokeObjectURL(s.sunMask); } catch {}
    }
    const rawBg = partial.bgFill ?? s.bgFill;
    const rawParts = partial.partFills ?? s.partFills;
    return {
      ...s,
      ...partial,
      bgFill: migrateFill(rawBg),
      partFills: Object.fromEntries(Object.entries(rawParts).map(([key, fill]) => [key, migrateFill(fill)])),
      parts: [],
      selectedPart: null,
    };
  }),

  reset3D: () => reset3DMemory(),

  setParts: (keys) => set((s) => {
    const same = keys.length === s.parts.length && keys.every((k, i) => k === s.parts[i]);
    if (same) return s;                   // same model re-init → keep fills
    const preserveHydrated = s.parts.length === 0;
    const fills: Record<string, FillSpec> = {};
    for (const k of keys) {
      if (preserveHydrated && s.partFills[k]) fills[k] = s.partFills[k];
      else if (DEFAULT_FILLS[k]) fills[k] = { ...DEFAULT_FILLS[k] };
    }
    return { parts: keys, partFills: fills, selectedPart: null };
  }),
  setPartFill: (key, patch) => set((s) => {
    const next = { ...DEF_FILL, ...s.partFills[key], ...patch } as FillSpec;
    return { partFills: { ...s.partFills, [key]: migrateFill(next) } };
  }),
  clearPartFill: (key) => set((s) => {
    const pf = { ...s.partFills };
    delete pf[key];
    return { partFills: pf };
  }),
  selectPart: (key) => set({ selectedPart: key }),
  setBgFill: (patch) => set((s) => {
    const next = { ...s.bgFill, ...patch } as FillSpec;
    return { bgFill: migrateFill(next) };
  }),
  setBgTexAmount: (v) => set({ bgTexAmount: v }),
  setBgTexScale: (v) => set({ bgTexScale: v }),
  setSunIntensity: (v) => set({ sunIntensity: v }),
  setSunShadow: (v) => set({ sunShadow: v }),
  setSunMask: (url) => set((s) => {
    if (s.sunMask?.startsWith('blob:') && s.sunMask !== url && !isMediaReferencedInHistory(null, s.sunMask)) {
      try { URL.revokeObjectURL(s.sunMask); } catch {}
    }
    return { sunMask: url };
  }),
  setSunMaskScale: (v) => set({ sunMaskScale: v }),
  setSunMaskOffset: (x, y) => set({ sunMaskOffsetX: x, sunMaskOffsetY: y }),
}));

function revoke3DBlobUrls(s: { models: Record<string, { url?: string | null }>; sunMask?: string | null }): void {
  for (const m of Object.values(s.models)) {
    if (m?.url?.startsWith('blob:')) {
      try { URL.revokeObjectURL(m.url); } catch {}
    }
  }
  if (s.sunMask?.startsWith('blob:')) {
    try { URL.revokeObjectURL(s.sunMask); } catch {}
  }
}

/**
 * Clear the live 3D state back to defaults.
 */
export function reset3DMemory(): void {
  revoke3DBlobUrls(use3DStore.getState());
  use3DStore.setState(() => initial3DState());
}
