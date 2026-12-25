import type { Grey0PostPass } from '../ir/types';

export const GREY0_STYLIZE_PASS_IDS = [
  'grey0-grain', 'grey0-film-gate-weave', 'grey0-scanlines', 'grey0-halftone', 'grey0-ascii', 'grey0-cartoon',
  'grey0-posterize', 'grey0-pixelate', 'grey0-wave', 'grey0-vignette', 'grey0-liquid-lens-sweep',
  'grey0-liquid-lens-ascii', 'grey0-liquid-lens-logo',
] as const;

export function sortGrey0PostPasses(passes: Grey0PostPass[]): Grey0PostPass[] {
  return passes.filter((pass) => pass.enabled).slice().sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
