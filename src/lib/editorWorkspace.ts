export type DesktopPanelState = {
  rail: boolean;
  templates: boolean;
  right: boolean;
  timeline: boolean;
};

export type InspectorTab = 'motion' | 'style' | 'media' | 'canvas';

export const DESKTOP_LAYOUT_VERSION = 'canvas-first-v1';

const DEFAULT_PANEL_STATE: DesktopPanelState = {
  rail: false,
  templates: true,
  right: true,
  timeline: false,
};

export function resolveDesktopPanelState(
  version: string | null,
  saved: Partial<DesktopPanelState> = {},
): DesktopPanelState {
  if (version !== DESKTOP_LAYOUT_VERSION) return { ...DEFAULT_PANEL_STATE };
  return { ...DEFAULT_PANEL_STATE, ...saved };
}

export function resolveInspectorTab({
  selectedCardId,
  activeTrackKind,
}: {
  selectedCardId: string | null;
  activeTrackKind: 'motion' | 'text' | 'adjustment' | 'media' | 'image' | null;
}): InspectorTab {
  if (selectedCardId && !selectedCardId.startsWith('text_') && !selectedCardId.startsWith('image_')) return 'media';
  if (activeTrackKind === 'media') return 'media';
  if (activeTrackKind === 'adjustment') return 'style';
  return 'motion';
}
