import * as THREE from 'three';
import type { Effect, EffectContext } from '@/lib/types';
import { passesOf, threeFragment } from './glsl';

const VERTEX = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export type ThreeMaterialCache = Map<string, THREE.ShaderMaterial[]>;
export const createThreeMaterialCache = (): ThreeMaterialCache => new Map();

/** Um material por PASSE desta instancia, na ordem em que rodam. */
export function threeMaterialsFor(effect: Effect, instanceId: string, cache: ThreeMaterialCache): THREE.ShaderMaterial[] {
  const key = `${instanceId}:${effect.meta.id}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const materiais = passesOf(effect).map((pass) => {
    const uniforms: Record<string, THREE.IUniform> = {
      map: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
    };
    for (const [name, type] of Object.entries(pass.uniformTypes ?? {})) {
      uniforms[name] = {
        value: type === 'float' ? 0
          : type === 'vec2' ? new THREE.Vector2()
          : type === 'vec3' ? new THREE.Vector3()
          : new THREE.Vector4(),
      };
    }
    return new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: threeFragment(effect, pass),
    });
  });

  cache.set(key, materiais);
  return materiais;
}

/** Push this frame's control values into the material. No recompilation. */
export function applyThreeUniforms(
  material: THREE.ShaderMaterial,
  effect: Effect,
  values: Record<string, any>,
  ctx: EffectContext,
  passIndex = 0,
): void {
  const pass = passesOf(effect)[passIndex];
  if (!pass) return;
  const u = material.uniforms;
  (u.uResolution.value as THREE.Vector2).set(ctx.width, ctx.height);
  u.uTime.value = ctx.time;
  const own = pass.uniforms(values, ctx);
  for (const [name, value] of Object.entries(own)) {
    const slot = u[name];
    if (!slot) continue;
    if (Array.isArray(value) || ArrayBuffer.isView(value)) (slot.value as any).fromArray(value as unknown as number[]);
    else slot.value = value;
  }
}

export function dropThreeMaterials(activeKeys: Set<string>, cache: ThreeMaterialCache): void {
  for (const key of [...cache.keys()]) {
    if (!activeKeys.has(key)) {
      cache.get(key)?.forEach((m) => m.dispose());
      cache.delete(key);
    }
  }
}

export function disposeThreeMaterials(cache: ThreeMaterialCache): void {
  cache.forEach((lista) => lista.forEach((m) => m.dispose()));
  cache.clear();
}
