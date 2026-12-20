import * as THREE from 'three';
import type { CardMaterialDef, CardMaterialId, CardMaterialUniformContext } from './types';
import { frostedGlassMaterial } from './frostedGlass';
import { holographicFoilMaterial } from './holographicFoil';
import { brushedMetalMaterial } from './brushedMetal';
import { acrylicSleeveMaterial } from './acrylicSleeve';
import { lenticularPrintMaterial } from './lenticularPrint';
import { crtPhosphorMaterial } from './crtPhosphor';
import { matteCeramicMaterial } from './matteCeramic';
import { risographPrintMaterial } from './risographPrint';
import { metallicFoilMaterial } from './metallicFoil';
import { inflatedPillowMaterial } from './inflatedPillow';
import { liquidMercuryMaterial } from './liquidMercury';
import { softJellyMaterial } from './softJelly';
import { liquidGlassMaterial } from './liquidGlass';
import { updateLiquidGlassUniforms, createLiquidGlassUniforms } from './liquidGlass';

const MATERIAL_MAP: Record<Exclude<CardMaterialId, 'none'>, CardMaterialDef> = {
  'frosted-glass': frostedGlassMaterial,
  'holographic-foil': holographicFoilMaterial,
  'brushed-metal': brushedMetalMaterial,
  'acrylic-sleeve': acrylicSleeveMaterial,
  'lenticular-print': lenticularPrintMaterial,
  'crt-phosphor': crtPhosphorMaterial,
  'matte-ceramic': matteCeramicMaterial,
  'risograph-print': risographPrintMaterial,
  'metallic-foil': metallicFoilMaterial,
  'inflated-pillow': inflatedPillowMaterial,
  'liquid-mercury': liquidMercuryMaterial,
  'soft-jelly': softJellyMaterial,
  'liquid-glass': liquidGlassMaterial,
};

let sharedSubdividedPlane: THREE.PlaneGeometry | null = null;

export function isCardMaterialId(value: unknown): value is CardMaterialId {
  return value === 'none' || (typeof value === 'string' && value in MATERIAL_MAP);
}

export function resolveBackfaceMaterial(
  values: Record<string, any>,
  defaultSide: 'image' | 'color' = 'image',
): { id: Exclude<CardMaterialId, 'none'>; intensity: number; tint: string } | undefined {
  if (String(values.backSide ?? defaultSide) !== 'material') return undefined;
  const id = values.backMaterial;
  return {
    id: isCardMaterialId(id) && id !== 'none' ? id : 'holographic-foil',
    intensity: 0.85,
    tint: String(values.backColor ?? '#d8dde6'),
  };
}

export function getCardMaterialDef(id: CardMaterialId): CardMaterialDef | null {
  if (id === 'none') return null;
  return MATERIAL_MAP[id] ?? null;
}

export function getSubdividedCardGeometry(): THREE.PlaneGeometry {
  if (!sharedSubdividedPlane) {
    sharedSubdividedPlane = new THREE.PlaneGeometry(1, 1, 24, 24);
  }
  return sharedSubdividedPlane;
}

export function createCardShaderMaterial(
  id: Exclude<CardMaterialId, 'none'>,
  side: THREE.Side = THREE.DoubleSide,
): THREE.ShaderMaterial {
  const def = MATERIAL_MAP[id];
  return new THREE.ShaderMaterial({
    vertexShader: def.vertexShader,
    fragmentShader: def.fragmentShader,
    transparent: true,
    depthWrite: true,
    side,
    uniforms: {
      uMap: { value: null },
      uMapTransform: { value: new THREE.Matrix3() },
      uUseMap: { value: 1 },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uDim: { value: 0 },
      uIntensity: { value: 0.75 },
      uScale: { value: 0.5 },
      uTint: { value: new THREE.Color('#d8dde6') },
      uCornerRadius: { value: 0 },
      uAspect: { value: 0.8 },
      uIsBackface: { value: 0 },
      ...(id === 'liquid-glass' ? createLiquidGlassUniforms() : {}),
    },
  });
}

export function updateCardShaderUniforms(
  mat: THREE.ShaderMaterial,
  ctx: CardMaterialUniformContext,
): void {
  const u = mat.uniforms;
  u.uMap.value = ctx.map;
  if (ctx.map) {
    ctx.map.updateMatrix();
    u.uMapTransform.value.copy(ctx.map.matrix);
  }
  u.uUseMap.value = ctx.useMap ? 1 : 0;
  u.uTime.value = ctx.time;
  u.uOpacity.value = ctx.opacity;
  u.uDim.value = ctx.dim;
  u.uIntensity.value = ctx.intensity;
  u.uScale.value = ctx.scale;
  u.uTint.value.copy(ctx.tint);
  u.uCornerRadius.value = ctx.cornerRadius;
  u.uAspect.value = ctx.aspect;
  u.uIsBackface.value = ctx.isBackface ? 1 : 0;
  mat.depthWrite = ctx.opacity > 0.995;
}

export { updateLiquidGlassUniforms, createLiquidGlassUniforms };
