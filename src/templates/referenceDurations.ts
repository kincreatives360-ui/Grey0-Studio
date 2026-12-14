// ============================================================
//  REFERENCE PRESET DURATIONS & ARTBOARD ASPECTS
//  Co-located outside useSceneStore so adding/editing ported
//  reference presets stays separate from store state management.
// ============================================================

import { carouselReferenceDurations } from './carousel';

export const ORBIT_3D_DURATION: Record<string, number> = {
  'orbit-3d-04': 20, 'orbit-3d-05': 20, 'orbit-3d-06': 18, 'orbit-3d-07': 36,
  'orbit-3d-08': 36, 'orbit-3d-09': 36,
  'orbit-3d-10': 20, 'orbit-3d-11': 20, 'orbit-3d-12': 11.25, 'orbit-3d-13': 25,
  'orbit-3d-14': 7.5,
  'orbit-3d-15': 20, 'orbit-3d-16': 20, 'orbit-3d-17': 20, 'orbit-3d-18': 30,
  'orbit-3d-19': 18, 'orbit-3d-20': 18, 'orbit-3d-21': 36, 'orbit-3d-22': 36,
  'orbit-3d-23': 20, 'orbit-3d-24': 10, 'orbit-3d-25': 10, 'orbit-3d-26': 10,
  'orbit-3d-27': 12,
};

export const ORBIT_3D_SQUARE = new Set([
  'orbit-3d-04', 'orbit-3d-05', 'orbit-3d-07', 'orbit-3d-08', 'orbit-3d-09',
]);

export const ARC_DURATION: Record<string, number> = {
  'arc-01': 4.2, 'arc-02': 13.5, 'arc-03': 13.5,
};

export const WHEEL_R_DURATION: Record<string, number> = {
  'wheel-r01': 20, 'wheel-r02': 12, 'wheel-r03': 12, 'wheel-r04': 10, 'wheel-r05': 12,
};

export const REF_2D_DURATION: Record<string, number> = {
  'revolve-01': 8, 'revolve-02': 7, 'revolve-03': 12, 'revolve-04': 10,
  'field-prox-01': 14.3, 'field-prox-02': 12, 'field-prox-03': 16,
  'field-prox-04': 15, 'field-prox-05': 14,
  'magazine-01': 10, 'magazine-02': 12, 'magazine-03': 10, 'magazine-04': 10,
  'magazine-05': 10, 'magazine-06': 10, 'magazine-07': 8, 'magazine-08': 10, 'magazine-09': 10,
};

export const GLOBE_R_DURATION: Record<string, number> = {
  'globe-r01': 7, 'globe-r02': 6, 'globe-r03': 15, 'globe-r04': 10,
  'globe-r05': 10, 'globe-r06': 15, 'globe-r07': 15, 'globe-r08': 10,
  'globe-r09': 10, 'globe-r10': 9, 'globe-r11': 15, 'globe-r12': 15,
  'globe-r13': 15, 'globe-r14': 15, 'globe-r15': 12, 'globe-r16': 10,
};

export const REF_3D_DURATION: Record<string, number> = {
  'ring-r01': 12.8, 'ring-r02': 16, 'ring-r03': 12.8, 'ring-r04': 15, 'ring-r05': 15,
  'ring-r06': 12.8, 'ring-r07': 12.8, 'ring-r08': 12.8, 'ring-r09': 12.8, 'ring-r10': 16,
  'ring-r11': 12.8, 'ring-r12': 20, 'ring-r13': 12.8, 'ring-r14': 12.8, 'ring-r15': 20,
  'coil-01': 10, 'coil-02': 10, 'coil-03': 10, 'coil-04': 15, 'coil-05': 12,
  'coil-06': 12, 'coil-07': 20, 'coil-08': 15, 'coil-09': 24,
  'carousel3d-01': 8, 'carousel3d-02': 9,
  'carousel3d-03': 8, 'carousel3d-04': 12, 'carousel3d-05': 20,
  'deck-r01': 7, 'deck-r02': 7, 'deck-r03': 7, 'deck-r04': 7, 'deck-r05': 10,
  'deck-r06': 7, 'deck-r07': 7, 'deck-r08': 7, 'deck-r09': 10, 'deck-r10': 10,
  'deck-r11': 10, 'deck-r12': 10,
};

export function resolveReferencePresetLayout(id: string): {
  duration: number | undefined;
  aspect: '1:1' | '3:4' | '4:5' | null;
  autoCardShape: boolean;
} {
  if (ORBIT_3D_DURATION[id] !== undefined) {
    return { duration: ORBIT_3D_DURATION[id], aspect: ORBIT_3D_SQUARE.has(id) ? '1:1' : '4:5', autoCardShape: true };
  }
  if (ARC_DURATION[id] !== undefined) {
    return { duration: ARC_DURATION[id], aspect: '4:5', autoCardShape: true };
  }
  if (WHEEL_R_DURATION[id] !== undefined) {
    return { duration: WHEEL_R_DURATION[id], aspect: '1:1', autoCardShape: true };
  }
  if (carouselReferenceDurations[id] !== undefined) {
    return { duration: carouselReferenceDurations[id], aspect: '3:4', autoCardShape: false };
  }
  if (REF_2D_DURATION[id] !== undefined) {
    return { duration: REF_2D_DURATION[id], aspect: '3:4', autoCardShape: false };
  }
  if (GLOBE_R_DURATION[id] !== undefined) {
    return { duration: GLOBE_R_DURATION[id], aspect: '3:4', autoCardShape: false };
  }
  if (REF_3D_DURATION[id] !== undefined) {
    return { duration: REF_3D_DURATION[id], aspect: '3:4', autoCardShape: false };
  }
  return { duration: undefined, aspect: null, autoCardShape: false };
}
