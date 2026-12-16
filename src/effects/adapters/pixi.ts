import { Filter, GlProgram } from 'pixi.js';
import type { Effect, EffectContext } from '@/lib/types';
import { passesOf, pixiFragment } from './glsl';

const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vTextureCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition( void )
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord( void )
{
    return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void)
{
    gl_Position = filterVertexPosition();
    vTextureCoord = filterTextureCoord();
}`;

const programas = new Map<string, GlProgram>();
const cache = new Map<string, Filter[]>();

/** Um filtro por PASSE desta instancia, na ordem em que rodam. */
export function pixiFiltersFor(effect: Effect, instanceId = effect.meta.id): Filter[] {
  const key = `${instanceId}:${effect.meta.id}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const filtros = passesOf(effect).map((pass, i) => {
    const uniforms: Record<string, { value: any; type: string }> = {
      uResolution: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
      uTime: { value: 0, type: 'f32' },
    };
    for (const [name, type] of Object.entries(pass.uniformTypes ?? {})) {
      uniforms[name] = {
        value: type === 'float' ? 0 : new Float32Array(type === 'vec2' ? 2 : type === 'vec3' ? 3 : 4),
        type: type === 'float' ? 'f32' : `${type}<f32>`,
      };
    }
    const chave = `${effect.meta.id}#${i}`;
    let programa = programas.get(chave);
    if (!programa) {
      programa = GlProgram.from({ vertex: VERTEX, fragment: pixiFragment(effect, pass), name: `fx-${chave}` });
      programas.set(chave, programa);
    }
    return new Filter({ glProgram: programa, resources: { fxUniforms: uniforms } });
  });

  cache.set(key, filtros);
  return filtros;
}

/** Atalho para quem so precisa do primeiro passe (efeitos de passe unico). */
export function pixiFilterFor(effect: Effect, instanceId = effect.meta.id): Filter {
  return pixiFiltersFor(effect, instanceId)[0];
}

/** Solta os filtros de instancias que sairam da cena. */
export function dropPixiFilters(vivas: Set<string>): void {
  for (const key of [...cache.keys()]) {
    const instanceId = key.split(':')[0];
    if (!vivas.has(key) && !vivas.has(instanceId)) {
      const filters = cache.get(key);
      filters?.forEach((f) => { try { f.destroy(); } catch {} });
      cache.delete(key);
    }
  }
}

/** Push this frame's control values into every pass. No recompilation. */
export function applyPixiUniforms(
  filtros: Filter | Filter[],
  effect: Effect,
  values: Record<string, any>,
  ctx: EffectContext,
): void {
  const lista = Array.isArray(filtros) ? filtros : [filtros];
  const passes = passesOf(effect);
  lista.forEach((filter, i) => {
    const pass = passes[i];
    if (!pass) return;
    const u = (filter.resources as any).fxUniforms.uniforms;
    u.uResolution[0] = ctx.width;
    u.uResolution[1] = ctx.height;
    u.uTime = ctx.time;
    const own = pass.uniforms(values, ctx);
    for (const [name, value] of Object.entries(own)) {
      if (!(name in u)) continue;
      if (Array.isArray(value) || ArrayBuffer.isView(value)) {
        const arr = value as ArrayLike<number>;
        if (!u[name]) continue;
        for (let k = 0; k < arr.length; k++) u[name][k] = arr[k];
      } else {
        u[name] = value;
      }
    }
  });
}

/** Test seam: drop the compiled programs (used by the verify script). */
export function clearPixiFilterCache(): void {
  for (const filters of cache.values()) {
    filters.forEach((f) => { try { f.destroy(); } catch {} });
  }
  cache.clear();
  for (const prog of programas.values()) {
    try { prog.destroy(); } catch {}
  }
  programas.clear();
}
