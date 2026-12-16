import { create } from 'zustand';

// Lightweight UI-only state (which nav section is active). Kept separate from
// the 2D scene store so 3D mode doesn't couple to motion/template state.
export type TimeFormat = 'standard' | 'timecode' | 'frames';
export type TimelineDensity = 'tight' | 'snug' | 'normal' | 'relaxed';
export type MaskToolShape = 'brush' | 'eraser' | 'rect' | 'ellipse';

export interface MaskToolState {
  active: boolean;
  tool: MaskToolShape;
  size: number;     // px 4..160
  hardness: number; // 0..1
}

export interface UIState {
  nav: string;              // active IconRail section id
  // Where "open project" goes back to. Projects is a launcher, not a place you
  // work in, so opening a project from it should return to the section you came
  // from rather than always dropping you in the library.
  lastEditorNav: string;
  theme: 'light' | 'dark';
  timeFormat: TimeFormat;
  timelineDensity: TimelineDensity;
  maskTool: MaskToolState;
  setMaskTool: (patch: Partial<MaskToolState>) => void;
  audioVolume: number; // 0..1
  audioMuted: boolean;
  customPalette: string[];
  setAudioVolume: (v: number) => void;
  setAudioMuted: (m: boolean) => void;
  addPaletteColor: (hex: string) => void;
  removePaletteColor: (hex: string) => void;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  tplCollapsed: boolean;    // left column folded to the original compact strip
  mobileTab: 'templates' | 'media' | 'adjust' | 'canvas';
  mobileProjectsOpen: boolean;
  mobilePanelOpen: boolean;
  setNav: (nav: string) => void;
  toggleTheme: () => void;
  setTimeFormat: (fmt: TimeFormat) => void;
  setTimelineDensity: (d: TimelineDensity) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  toggleTplCollapsed: () => void;
  setMobileTab: (tab: UIState['mobileTab']) => void;
  setMobileProjectsOpen: (open: boolean) => void;
  setMobilePanelOpen: (open: boolean) => void;
  hydratePreferences: () => void;
}

const PREFS_KEY = 'motion-ui-preferences';

type UIPreferences = Pick<
  UIState,
  'theme' | 'leftCollapsed' | 'rightCollapsed' | 'tplCollapsed' | 'customPalette' | 'timeFormat' | 'timelineDensity' | 'audioVolume' | 'audioMuted'
>;

const DEFAULT_PALETTE = ['#0f172a', '#6366f1', '#22d3ee', '#f43f5e', '#fef08a', '#ffffff'];

function savePreferences(prefs: UIPreferences) {
  if (typeof window === 'undefined') return;
  document.documentElement.dataset.theme = prefs.theme;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({
      theme: prefs.theme,
      leftCollapsed: prefs.leftCollapsed,
      rightCollapsed: prefs.rightCollapsed,
      tplCollapsed: prefs.tplCollapsed,
      customPalette: prefs.customPalette,
      timeFormat: prefs.timeFormat,
      timelineDensity: prefs.timelineDensity,
      audioVolume: prefs.audioVolume,
      audioMuted: prefs.audioMuted,
    }));
  } catch {
    // QuotaExceededError or restricted storage — non-fatal
  }
}

export const useUIStore = create<UIState>((set) => ({
  nav: 'library',
  lastEditorNav: 'library',
  theme: 'light',
  timeFormat: 'standard',
  timelineDensity: 'snug',
  maskTool: { active: false, tool: 'brush', size: 42, hardness: 0.85 },
  setMaskTool: (patch) => set((state) => {
    const next = { ...state.maskTool, ...patch };
    if (patch.size !== undefined) {
      next.size = Number.isFinite(patch.size) ? Math.max(4, Math.min(160, Math.round(patch.size))) : state.maskTool.size;
    }
    if (patch.hardness !== undefined) {
      next.hardness = Number.isFinite(patch.hardness) ? Math.max(0, Math.min(1, patch.hardness)) : state.maskTool.hardness;
    }
    return { maskTool: next };
  }),
  audioVolume: 1,
  audioMuted: false,
  customPalette: DEFAULT_PALETTE,
  setAudioVolume: (audioVolume) => set((state) => {
    const nextVol = Number.isFinite(audioVolume) ? Math.max(0, Math.min(1, audioVolume)) : state.audioVolume;
    savePreferences({ ...state, audioVolume: nextVol });
    return { audioVolume: nextVol };
  }),
  setAudioMuted: (audioMuted) => set((state) => {
    savePreferences({ ...state, audioMuted });
    return { audioMuted };
  }),
  addPaletteColor: (hex) => set((state) => {
    const clean = hex.trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(clean) || state.customPalette.includes(clean)) return {};
    const next = { ...state, customPalette: [...state.customPalette, clean] };
    savePreferences(next);
    return { customPalette: next.customPalette };
  }),
  removePaletteColor: (hex) => set((state) => {
    const clean = hex.trim().toLowerCase();
    const next = { ...state, customPalette: state.customPalette.filter((c) => c !== clean) };
    savePreferences(next);
    return { customPalette: next.customPalette };
  }),
  leftCollapsed: false,
  rightCollapsed: false,
  tplCollapsed: false,
  mobileTab: 'templates',
  mobileProjectsOpen: false,
  mobilePanelOpen: false,
  setNav: (nav) => set(nav === 'projects' ? { nav } : { nav, lastEditorNav: nav }),
  toggleTheme: () => set((state) => {
    const next = { ...state, theme: state.theme === 'dark' ? 'light' as const : 'dark' as const };
    savePreferences(next);
    return { theme: next.theme };
  }),
  setTimeFormat: (timeFormat) => set((state) => {
    savePreferences({ ...state, timeFormat });
    return { timeFormat };
  }),
  setTimelineDensity: (timelineDensity) => set((state) => {
    savePreferences({ ...state, timelineDensity });
    return { timelineDensity };
  }),
  toggleLeftPanel: () => set((state) => {
    const next = { ...state, leftCollapsed: !state.leftCollapsed };
    savePreferences(next);
    return { leftCollapsed: next.leftCollapsed };
  }),
  toggleRightPanel: () => set((state) => {
    const next = { ...state, rightCollapsed: !state.rightCollapsed };
    savePreferences(next);
    return { rightCollapsed: next.rightCollapsed };
  }),
  toggleTplCollapsed: () => set((state) => {
    const next = { ...state, tplCollapsed: !state.tplCollapsed };
    savePreferences(next);
    return { tplCollapsed: next.tplCollapsed };
  }),
  setMobileTab: (mobileTab) => set({ mobileTab, mobilePanelOpen: true }),
  setMobileProjectsOpen: (mobileProjectsOpen) => set({ mobileProjectsOpen }),
  setMobilePanelOpen: (mobilePanelOpen) => set({ mobilePanelOpen }),
  hydratePreferences: () => set((state) => {
    if (typeof window === 'undefined') return {};
    let saved: Partial<UIPreferences> = {};
    try { saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}'); } catch { /* use defaults */ }
    const theme = saved.theme === 'dark' || saved.theme === 'light'
      ? saved.theme
      : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const validPalette = Array.isArray(saved.customPalette)
      ? saved.customPalette.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim())).map((c) => c.trim().toLowerCase())
      : [];
    const next = {
      theme,
      leftCollapsed: typeof saved.leftCollapsed === 'boolean' ? saved.leftCollapsed : state.leftCollapsed,
      rightCollapsed: typeof saved.rightCollapsed === 'boolean' ? saved.rightCollapsed : state.rightCollapsed,
      tplCollapsed: typeof saved.tplCollapsed === 'boolean' ? saved.tplCollapsed : state.tplCollapsed,
      customPalette: validPalette.length > 0 ? validPalette : state.customPalette,
      timeFormat: (saved.timeFormat === 'standard' || saved.timeFormat === 'timecode' || saved.timeFormat === 'frames') ? saved.timeFormat : state.timeFormat,
      timelineDensity: (saved.timelineDensity === 'tight' || saved.timelineDensity === 'snug' || saved.timelineDensity === 'normal' || saved.timelineDensity === 'relaxed') ? saved.timelineDensity : state.timelineDensity,
      audioVolume: typeof saved.audioVolume === 'number' && Number.isFinite(saved.audioVolume) ? Math.max(0, Math.min(1, saved.audioVolume)) : state.audioVolume,
      audioMuted: typeof saved.audioMuted === 'boolean' ? saved.audioMuted : state.audioMuted,
    };
    savePreferences({ ...state, ...next });
    return next;
  }),
}));
