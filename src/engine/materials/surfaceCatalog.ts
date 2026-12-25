import type { CardMaterialDef } from '../../lib/materials/types';
import { acrylicSleeveMaterial } from '../../lib/materials/acrylicSleeve';
import { brushedMetalMaterial } from '../../lib/materials/brushedMetal';
import { crtPhosphorMaterial } from '../../lib/materials/crtPhosphor';
import { frostedGlassMaterial } from '../../lib/materials/frostedGlass';
import { holographicFoilMaterial } from '../../lib/materials/holographicFoil';
import { inflatedPillowMaterial } from '../../lib/materials/inflatedPillow';
import { lenticularPrintMaterial } from '../../lib/materials/lenticularPrint';
import { liquidGlassMaterial } from '../../lib/materials/liquidGlass';
import { liquidMercuryMaterial } from '../../lib/materials/liquidMercury';
import { matteCeramicMaterial } from '../../lib/materials/matteCeramic';
import { metallicFoilMaterial } from '../../lib/materials/metallicFoil';
import { risographPrintMaterial } from '../../lib/materials/risographPrint';
import { softJellyMaterial } from '../../lib/materials/softJelly';

import { GREY0_VOLUMETRIC_KINDS, type Grey0VolumetricKind } from './volumetricHolo';

export type Grey0MaterialKind =
  | 'grey0-acrylic-sleeve'
  | 'grey0-brushed-metal'
  | 'grey0-crt-phosphor'
  | 'grey0-frosted-glass'
  | 'grey0-holographic-foil'
  | 'grey0-inflated-pillow'
  | 'grey0-lenticular-print'
  | 'grey0-liquid-glass'
  | 'grey0-liquid-mercury'
  | 'grey0-matte-ceramic'
  | 'grey0-metallic-foil'
  | 'grey0-risograph-print'
  | 'grey0-soft-jelly'
  | 'grey0-paper-pbr'
  | Grey0VolumetricKind
  | 'grey0-custom-glsl';

export type Grey0SurfaceKind = Exclude<Grey0MaterialKind, 'grey0-custom-glsl' | Grey0VolumetricKind>;

export interface Grey0MaterialShaderSource {
  sourceId: string;
  vertexShader: string;
  fragmentShader: string;
}

export interface Grey0SurfaceDefinition {
  id: Grey0SurfaceKind;
  label: string;
  group: 'optical' | 'tactile' | 'pbr';
  needsSubdivision: boolean;
  shader?: Grey0MaterialShaderSource;
  pbrDefaults?: { color: string; roughness: number; metalness: number };
}

function portGrey0Surface(id: Grey0SurfaceKind, source: CardMaterialDef): Grey0SurfaceDefinition {
  return {
    id,
    label: source.label,
    group: source.group.toLowerCase() as 'optical' | 'tactile',
    needsSubdivision: source.needsSubdivision,
    shader: { sourceId: source.id, vertexShader: source.vertexShader, fragmentShader: source.fragmentShader },
  };
}

export const GREY0_SURFACE_CATALOG: Record<Grey0SurfaceKind, Grey0SurfaceDefinition> = {
  'grey0-acrylic-sleeve': portGrey0Surface('grey0-acrylic-sleeve', acrylicSleeveMaterial),
  'grey0-brushed-metal': portGrey0Surface('grey0-brushed-metal', brushedMetalMaterial),
  'grey0-crt-phosphor': portGrey0Surface('grey0-crt-phosphor', crtPhosphorMaterial),
  'grey0-frosted-glass': portGrey0Surface('grey0-frosted-glass', frostedGlassMaterial),
  'grey0-holographic-foil': portGrey0Surface('grey0-holographic-foil', holographicFoilMaterial),
  'grey0-inflated-pillow': portGrey0Surface('grey0-inflated-pillow', inflatedPillowMaterial),
  'grey0-lenticular-print': portGrey0Surface('grey0-lenticular-print', lenticularPrintMaterial),
  'grey0-liquid-glass': portGrey0Surface('grey0-liquid-glass', liquidGlassMaterial),
  'grey0-liquid-mercury': portGrey0Surface('grey0-liquid-mercury', liquidMercuryMaterial),
  'grey0-matte-ceramic': portGrey0Surface('grey0-matte-ceramic', matteCeramicMaterial),
  'grey0-metallic-foil': portGrey0Surface('grey0-metallic-foil', metallicFoilMaterial),
  'grey0-risograph-print': portGrey0Surface('grey0-risograph-print', risographPrintMaterial),
  'grey0-soft-jelly': portGrey0Surface('grey0-soft-jelly', softJellyMaterial),
  'grey0-paper-pbr': {
    id: 'grey0-paper-pbr', label: 'Paper PBR', group: 'pbr', needsSubdivision: false,
    pbrDefaults: { color: '#ede9df', roughness: 0.86, metalness: 0 },
  },
};

export const GREY0_SURFACE_KINDS = Object.keys(GREY0_SURFACE_CATALOG) as Grey0SurfaceKind[];
export { GREY0_VOLUMETRIC_KINDS, type Grey0VolumetricKind };
