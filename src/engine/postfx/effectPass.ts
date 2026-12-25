import { ShaderMaterial, Vector2 } from 'three';
import { effects } from '../../effects';
import { threeFragment } from '../../effects/adapters/glsl';
import type { Effect } from '../../lib/types';
import type { Grey0PostPass } from '../ir/types';

const grey0Id = (sourceId: string) => sourceId.startsWith('rb-') ? `grey0-bg-${sourceId.slice(3)}` : `grey0-${sourceId}`;
const rename = (shader: string) => shader
  .replace(/\buTexture\b/g, 'uGrey0InputTexture')
  .replace(/\bmap\b/g, 'uGrey0InputTexture')
  .replace(/\buResolution\b/g, 'uGrey0Resolution')
  .replace(/\buTime\b/g, 'uGrey0TimeSec')
  .replace(/\bvUv\b/g, 'vGrey0Uv')
  .replace(/\bfx([A-Za-z0-9_]*)\b/g, 'grey0Fx$1');

export function grey0EffectId(sourceId: string): string { return grey0Id(sourceId); }
export function findGrey0Effect(id: string): Effect | undefined {
  return Object.values(effects).find((effect) => grey0Id(effect.meta.id) === id);
}

export function createGrey0EffectMaterial(effect: Effect, pass: Grey0PostPass, width: number, height: number, timeSec: number): ShaderMaterial {
  const values = Object.fromEntries(effect.controls.map((control) => [control.key, control.default]));
  Object.assign(values, pass.parameters ?? {});
  const mapped = effect.shader.uniforms(values, { width, height, time: timeSec });
  const uniforms: Record<string, { value: unknown }> = {
    uGrey0InputTexture: { value: null },
    uGrey0Resolution: { value: new Vector2(width, height) },
    uGrey0TimeSec: { value: timeSec },
  };
  for (const [name, value] of Object.entries(mapped)) uniforms[name.replace(/^u/, 'uGrey0')] = { value };
  if (pass.maskAssetId) uniforms.uGrey0Mask = { value: null };
  let source = threeFragment(effect);
  if (pass.maskAssetId) {
    source = source.replace('uniform sampler2D map;', 'uniform sampler2D map; uniform sampler2D uGrey0Mask;');
    source = source.replace(/void main\(\)\s*\{[\s\S]*?\n\}/, 'void main(){ vec2 p=vUv*uResolution; vec4 original=fxSample(p); vec4 effected=fxMain(p); float maskValue=texture2D(uGrey0Mask,vUv).r; vec4 mixedColor=mix(original,effected,maskValue); gl_FragColor=vec4(fx_toLinear(mixedColor.rgb),mixedColor.a); }');
  }
  return new ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vGrey0Uv; void main(){vGrey0Uv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: rename(source),
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}
