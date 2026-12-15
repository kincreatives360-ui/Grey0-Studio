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
  'stack-arc-01': 13.5, 'stack-stairs-01': 13.5, 'stack-radial-01': 2.5,
  'stack-infinite-01': 12.5, 'stack-infinite-02': 12.5, 'stack-infinite-03': 12.5, 'stack-infinite-04': 12.5,
  'perspective-01': 45, 'perspective-02': 45, 'perspective-03': 45, 'perspective-04': 25.5, 'perspective-05': 14.25,
  'organic-01': 11.75, 'organic-02': 11.75, 'organic-03': 11.75, 'organic-04': 11.75, 'organic-05': 11.75,
  'organic-06': 11.75, 'organic-07': 30.25, 'organic-08': 22.75, 'organic-09': 22.75, 'organic-10': 22.75,
  'organic-11': 45, 'organic-12': 45, 'organic-13': 14.25,
  'paper-ball-01': 18, 'paper-ball-02': 18, 'paper-ball-03': 18,
  'paper-carousel-01': 13.5, 'paper-carousel-02': 13.5, 'paper-carousel-03': 13.5, 'paper-carousel-04': 13.5,
  'paper-carousel-05': 13.5, 'paper-carousel-06': 13.5, 'paper-carousel-07': 13.5,
  'sphere-brace-01': 30, 'sphere-brace-02': 30, 'sphere-brace-03': 30,
  'sphere-gen-01': 15, 'sphere-gen-02': 9, 'sphere-gen-03': 15, 'sphere-gen-04': 10,
  'twist-01': 14, 'twist-02': 14, 'twist-03': 10, 'twist-04': 10, 'twist-05': 10, 'twist-06': 10,
  'movo-showcase-01': 9.45, 'movo-showcase-02': 6.25, 'movo-showcase-03': 7.8,
  'movo-showcase-04': 7.8, 'movo-showcase-05': 7.8, 'movo-showcase-06': 7.8,
  'slider-pure-01': 13, 'slider-pure-02': 13, 'slider-pure-03': 13, 'slider-pure-04': 13,
  'slider-pure-05': 13, 'slider-pure-06': 13, 'slider-pure-07': 13, 'slider-pure-08': 13,
  'slider-pure-09': 13, 'slider-pure-10': 13, 'slider-pure-11': 13.41, 'slider-pure-12': 13.41,
  'slider-scale-01': 23.4, 'slider-scale-02': 23.4, 'slider-scale-03': 23.4, 'slider-scale-04': 23.4,
  'slider-scale-05': 23.4, 'slider-scale-06': 23.4, 'slider-scale-07': 23.4,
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
    const isSquare =
      id === 'stack-arc-01' ||
      id.startsWith('stack-infinite-') ||
      id.startsWith('perspective-') ||
      id.startsWith('organic-') ||
      id.startsWith('slider-scale-') ||
      (id.startsWith('slider-pure-') && id !== 'slider-pure-11' && id !== 'slider-pure-12');
    const isFourFive =
      id === 'stack-stairs-01' ||
      id === 'stack-radial-01' ||
      id.startsWith('paper-') ||
      id.startsWith('sphere-brace-') ||
      id.startsWith('sphere-gen-') ||
      id.startsWith('twist-') ||
      id.startsWith('movo-showcase-') ||
      id === 'slider-pure-11' ||
      id === 'slider-pure-12';
    return {
      duration: REF_3D_DURATION[id],
      aspect: isSquare ? '1:1' : isFourFive ? '4:5' : '3:4',
      autoCardShape: isSquare || isFourFive,
    };
  }
  return { duration: undefined, aspect: null, autoCardShape: false };
}
