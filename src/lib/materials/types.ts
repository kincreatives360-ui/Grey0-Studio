import type * as THREE from 'three';

export type CardMaterialId =
  | 'none'
  | 'frosted-glass'
  | 'holographic-foil'
  | 'brushed-metal'
  | 'acrylic-sleeve'
  | 'matte-ceramic'
  | 'risograph-print'
  | 'crt-phosphor'
  | 'lenticular-print'
  | 'metallic-foil'
  | 'inflated-pillow'
  | 'liquid-mercury'
  | 'soft-jelly'
  | 'liquid-glass';

export type BackfaceMode = 'image' | 'color' | 'material';

export interface CardMaterialConfig {
  id: CardMaterialId;
  /** 0..1 strength of the material effect (default 0.75). */
  intensity?: number;
  /** Optional tint hex color (used mainly for backfaces & metallic/ceramic tones). */
  tint?: string;
  /** 0..1 scale/frequency parameter where applicable. */
  scale?: number;
  // Liquid glass parameters
  glassWidth?: number;
  glassRefraction?: number;
  glassDispersion?: number;
  glassBulge?: number;
  glassSoft?: number;
  glassFeather?: number;
  glassHighlight?: number;
  glassEdges?: { top: number; bottom: number; left: number; right: number };
  glassCurve?: number;
}

export interface CardMaterialUniformContext {
  map: THREE.Texture | null;
  useMap: boolean;
  time: number;
  opacity: number;
  dim: number;
  intensity: number;
  scale: number;
  tint: THREE.Color;
  cornerRadius: number;
  aspect: number;
  isBackface: boolean;
}

export interface CardMaterialDef {
  id: Exclude<CardMaterialId, 'none'>;
  label: string;
  group: 'Optical' | 'Tactile';
  /** True when the vertex shader displaces interior vertices and needs a subdivided quad. */
  needsSubdivision: boolean;
  vertexShader: string;
  fragmentShader: string;
}

export const CARD_MATERIAL_OPTIONS: Array<{
  value: CardMaterialId;
  label: string;
  group?: 'Optical' | 'Tactile';
}> = [
  { value: 'none', label: 'None (Standard)' },
  { value: 'frosted-glass', label: 'Frosted / Fluted Glass', group: 'Optical' },
  { value: 'holographic-foil', label: 'Holographic Foil', group: 'Optical' },
  { value: 'brushed-metal', label: 'Brushed Metal', group: 'Optical' },
  { value: 'acrylic-sleeve', label: 'Acrylic Clearcoat', group: 'Optical' },
  { value: 'lenticular-print', label: 'Lenticular Print', group: 'Optical' },
  { value: 'crt-phosphor', label: 'CRT Phosphor Glass', group: 'Optical' },
  { value: 'liquid-glass', label: 'Liquid Glass', group: 'Optical' },
  { value: 'matte-ceramic', label: 'Matte Ceramic', group: 'Tactile' },
  { value: 'risograph-print', label: 'Risograph Halftone', group: 'Tactile' },
  { value: 'metallic-foil', label: 'Crinkled Foil', group: 'Tactile' },
  { value: 'inflated-pillow', label: 'Inflated Pillow', group: 'Tactile' },
  { value: 'liquid-mercury', label: 'Liquid Mercury', group: 'Tactile' },
  { value: 'soft-jelly', label: 'Soft Silicone', group: 'Tactile' },
];

export const BACKFACE_MATERIAL_OPTIONS = CARD_MATERIAL_OPTIONS.filter(
  (opt): opt is { value: Exclude<CardMaterialId, 'none'>; label: string; group: 'Optical' | 'Tactile' } =>
    opt.value !== 'none',
);

export const BACK_MATERIAL_VALUES: Array<Exclude<CardMaterialId, 'none'>> =
  BACKFACE_MATERIAL_OPTIONS.map((o) => o.value);

export const BACK_MATERIAL_LABELS: Record<string, string> = Object.fromEntries(
  BACKFACE_MATERIAL_OPTIONS.map((o) => [o.value, o.label]),
);
