import { BufferAttribute, BufferGeometry, DoubleSide, Matrix3, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import {
  bakePaperSync,
  paperBakeKey,
  peekPaperBake,
  requestPaperBake,
} from '../../lib/paper/bakeCache';
import { CrumpleSampler } from '../../lib/paper/crumpleSampler';
import type { PaperBakeResult } from '../../lib/paper/types';
import { CLOTH_FRAGMENT_SHADER, CLOTH_VERTEX_SHADER, getClothPlaneGeometry } from '../../lib/clothShader';
import type { Grey0Frame } from '../ir/types';

export interface Grey0PaperParams {
  aspect?: number;
  density?: number;
  sharpness?: number;
  variants?: number;
  seed?: number;
  crumple?: number;
  creased?: boolean;
}

export interface Grey0ClothParams {
  seed?: number;
  wind?: number;
  stiffness?: number;
  carryLag?: number;
  drape?: number;
  flutter?: number;
  fold?: number;
}

const samplerCache = new WeakMap<PaperBakeResult, CrumpleSampler>();
const PAPER_LIGHT_DIR = new Vector3(-2.5, 3.5, 5).normalize();

export function getGrey0PaperBakeKey(params: Grey0PaperParams): string {
  return paperBakeKey(
    params.aspect ?? 0.8,
    params.density ?? 10,
    params.sharpness ?? 0.55,
    params.variants ?? 1,
  );
}

export function requestGrey0PaperBake(params: Grey0PaperParams, onReady?: () => void): PaperBakeResult | null {
  const aspect = params.aspect ?? 0.8;
  const density = params.density ?? 10;
  const sharpness = params.sharpness ?? 0.55;
  const variants = params.variants ?? 1;
  return requestPaperBake(aspect, density, sharpness, variants, onReady) ?? null;
}

export function bakeGrey0PaperSync(params: Grey0PaperParams): PaperBakeResult {
  const aspect = params.aspect ?? 0.8;
  const density = params.density ?? 10;
  const sharpness = params.sharpness ?? 0.55;
  const variants = params.variants ?? 1;
  const key = paperBakeKey(aspect, density, sharpness, variants);
  const hit = peekPaperBake(key);
  if (hit) return hit;
  return bakePaperSync({ key, sheetAspect: aspect, density, sharpness, variants });
}

export function createGrey0PaperGeometry(bake: PaperBakeResult, width = 1.25, height = 1.65): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(bake.rest), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(bake.uvs), 2));
  geometry.setIndex(Array.from(bake.indices));
  geometry.scale(width, height / Math.max(0.1, bake.sheetAspect), 1);
  geometry.computeVertexNormals();
  return geometry;
}

export function updateGrey0PaperGeometry(
  geometry: BufferGeometry,
  bake: PaperBakeResult,
  params: Grey0PaperParams,
  width = 1.25,
  height = 1.65,
): void {
  let sampler = samplerCache.get(bake);
  if (!sampler) {
    sampler = new CrumpleSampler(bake);
    samplerCache.set(bake, sampler);
  }
  const variantIdx = Math.abs(Math.round(params.seed ?? 0)) % Math.max(1, bake.layouts.length);
  const amount = Math.max(0, Math.min(1, params.crumple ?? 0));
  const memory = params.creased ? 0.5 : 0;
  const sharpness = params.sharpness ?? 0.55;
  sampler.sampleIntoGeometry(geometry, variantIdx, amount, memory, sharpness, PAPER_LIGHT_DIR, 1.0);
  const posAttr = geometry.getAttribute('position') as BufferAttribute | undefined;
  if (posAttr) {
    const arr = posAttr.array as Float32Array;
    const scaleY = height / Math.max(0.1, bake.sheetAspect);
    for (let i = 0; i < posAttr.count; i++) {
      arr[i * 3] *= width;
      arr[i * 3 + 1] *= scaleY;
    }
    posAttr.needsUpdate = true;
  }
}

export function getGrey0ClothGeometry(): PlaneGeometry {
  return getClothPlaneGeometry();
}

export function createGrey0ClothMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: CLOTH_VERTEX_SHADER,
    fragmentShader: CLOTH_FRAGMENT_SHADER,
    side: DoubleSide,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
    uniforms: {
      uMap: { value: null },
      uMapTransform: { value: new Matrix3() },
      uTime: { value: 0 },
      uSeed: { value: 1 },
      uWind: { value: 0.75 },
      uStiffness: { value: 0.85 },
      uCarryLag: { value: 0.4 },
      uDrape: { value: 0.35 },
      uFlutter: { value: 0.5 },
      uFold: { value: 0.3 },
      uVelocity: { value: new Vector2(0, 0) },
      uWeave: { value: 0.3 },
      uSheen: { value: 0.4 },
      uGloss: { value: 0.25 },
      uRadius: { value: 0.04 },
      uOpacity: { value: 1 },
      uDim: { value: 0 },
    },
  });
}

export function applyGrey0PhysicsModifier(frame: Grey0Frame, timeSec: number): Grey0Frame {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  for (const node of frame.nodes) {
    if (node.kind !== 'deformable-sheet') continue;
    node.material.parameters.timeSec = safeTime;
  }
  return frame;
}
