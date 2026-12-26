import type { Grey0BrandKit } from '../../assets/BrandKit';
import type { Grey0Frame, Grey0Node } from '../../ir/types';

export const GREY0_BLUEPRINT_FAMILIES = [
  'card-drop',
  'carousel-3d',
  'cover-shuffle',
  'cubic',
  'elevator',
  'feed',
  'fold',
  'globe',
  'hero',
  'image-repeater',
  'orbital-ring',
  'parallax',
  'physics',
  'portal',
  'ribbon',
  'rotary',
  'slider',
  'spool',
  'universe',
] as const;

export type Grey0BlueprintFamily = (typeof GREY0_BLUEPRINT_FAMILIES)[number];

export interface Grey0BlueprintParam {
  value?: number | string | boolean;
  default?: number | string | boolean;
  [key: string]: unknown;
}

export interface Grey0ComponentBlueprint {
  id: string;
  name: string;
  kind?: string;
  version?: number;
  layout: {
    type: string;
    count?: number;
    frames?: number;
    sides?: number;
    gap?: number;
    radius?: number;
    [key: string]: unknown;
  };
  pose?: {
    tilt?: { x?: number; y?: number; z?: number };
    stagger?: { radial?: number; vertical?: number };
  };
  behaviour?: {
    type?: string;
    direction?: string;
    tone?: string;
  };
  timing?: {
    hold?: number;
    transition?: number;
    loop?: boolean;
  };
  content?: {
    kind?: string;
    count?: number;
    aspect?: string;
  };
  params?: Record<string, Grey0BlueprintParam>;
  [key: string]: unknown;
}

export interface Grey0UniverseBlueprint {
  name: string;
  type: 'quint-composition';
  version?: number;
  defs?: Record<string, Grey0ComponentBlueprint>;
  brand?: {
    palette?: string[];
    font?: string;
  };
  bg?: string;
  grad?: string[];
  textsOn?: boolean;
  texts?: Array<{ text?: string; color?: string; size?: number }>;
  [key: string]: unknown;
}

export type Grey0BlueprintDocument = Grey0ComponentBlueprint | Grey0UniverseBlueprint;

export interface Grey0BlueprintRequest {
  family: Grey0BlueprintFamily;
  presetId: string;
  blueprint: Grey0BlueprintDocument;
  timeSec: number;
  width: number;
  height: number;
  brandKit?: Grey0BrandKit;
  assetIds?: string[];
}

export type Grey0BlueprintCardPose = {
  position: [number, number, number];
  euler: [number, number, number];
  scale: [number, number, number];
  opacity: number;
  width: number;
  height: number;
  radius: number;
  bend?: number;
  bendY?: number;
  brightness?: number;
  zBias?: number;
  img?: number;
};

export interface Grey0BlueprintEvalContext {
  count: number;
  phase: number;
  timeSec: number;
  cardWidth: number;
  cardHeight: number;
  cornerRadius: number;
  gap: number;
  radius: number;
  direction: number;
  bp: Grey0ComponentBlueprint;
}

export type Grey0BlueprintFamilyEvaluator = (ctx: Grey0BlueprintEvalContext) => Grey0BlueprintCardPose[];
export type Grey0BlueprintPostBuild = (frame: Grey0Frame, nodes: Grey0Node[]) => Grey0Frame;
