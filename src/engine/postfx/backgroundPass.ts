export const GREY0_BACKGROUND_PRESET_PREFIX = 'grey0-bg-';
export const GREY0_BACKGROUND_MODES = ['grey0-solid', 'grey0-gradient', 'grey0-image'] as const;

export function isGrey0ProceduralBackground(id: string): boolean { return id.startsWith(GREY0_BACKGROUND_PRESET_PREFIX); }
