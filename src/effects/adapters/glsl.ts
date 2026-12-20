// Shader assembly for both engines, with no engine imported.
//
// Split out of the adapters on purpose: this is the part worth testing, and a
// verify script that had to import pixi.js (which wants a DOM) or three (which
// wants a GL context) to look at a string would test neither. Here it is plain
// string work, so scripts/verify-effects.cjs exercises the REAL generator.
import type { Effect, EffectShader } from '@/lib/types';

/** Todo passe do efeito, em ordem. `shader` e sempre o primeiro. */
export function passesOf(effect: Effect): EffectShader[] {
  return [effect.shader, ...(effect.passes ?? [])];
}

/** Names the adapters inject. An effect redeclaring one is a compile error. */
export const RESERVED = ['uTexture', 'map', 'uInputSize', 'uResolution', 'uTime', 'fxSample', 'fxMain', 'vTextureCoord', 'vUv'];

// sRGB <-> linear, exact formula
const SRGB_HELPERS = `
vec3 fx_toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 fx_toLinear(vec3 c) {
  return mix(c / 12.92, pow((max(c, vec3(0.0)) + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}`;

// AREA DE APLICACAO: onde no quadro o efeito age.
const AREA_HELPERS = `
float fx_areaMask(vec2 p, float area, float band) {
  if (area < 0.5 || area > 2.5) return 1.0;
  vec2 n = abs(p - uResolution * 0.5) / max(uResolution * 0.5, vec2(1.0));
  float m = (area < 1.5) ? max(n.x, n.y) : length(n) * 0.70710678;
  float b = clamp(band, 0.001, 1.0);
  return smoothstep(1.0 - b, 1.0, m);
}`;

// Os helpers de espaco de cor e de area tambem sao injetados, entao tambem sao
// reservados.
RESERVED.push('fx_toSrgb', 'fx_toLinear', 'fx_areaMask');

/** Parse a #RGB or #RRGGBB hex color string into [0..1, 0..1, 0..1] sRGB tuple */
export function parseHexColor(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return [isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b];
  }
  return [0, 0, 0];
}

function declarations(pass: EffectShader): string {
  return Object.entries(pass.uniformTypes ?? {})
    .map(([name, type]) => `uniform ${type} ${name};`)
    .join('\n');
}

/** GLSL ES 3.00 fragment for Pixi, where a pixel coordinate must unmap through uInputSize. */
export function pixiFragment(effect: Effect, pass: EffectShader = effect.shader): string {
  return `#version 300 es
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec2 uResolution;
uniform float uTime;
${declarations(pass)}

// uInputSize.xy is the filter area in pixels, .zw its offset inside the texture
// Pixi actually allocated — a filter's input can be padded, so a pixel
// coordinate is not just uv * resolution.
vec2 fx_toPixels(vec2 uv) { return uv * uInputSize.xy + uInputSize.zw; }
vec2 fx_toUv(vec2 p)      { return (p - uInputSize.zw) / max(uInputSize.xy, vec2(1.0)); }
vec4 fxSample(vec2 p)     { return texture(uTexture, fx_toUv(p)); }

${AREA_HELPERS}

${pass.fragment}

void main(void) {
  finalColor = fxMain(fx_toPixels(vTextureCoord));
}`;
}

/** GLSL ES 3.00 fragment for WebGL2 fullscreen FBO post-processing (Align renderer). */
export function webgl2Fragment(effect: Effect, pass: EffectShader = effect.shader): string {
  return `#version 300 es
precision highp float;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform float uTime;
${declarations(pass)}

vec4 fxSample(vec2 p) {
  vec2 uv = vec2(p.x / max(uResolution.x, 1.0), 1.0 - p.y / max(uResolution.y, 1.0));
  return texture(uTexture, uv);
}

${AREA_HELPERS}

${pass.fragment}

void main(void) {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
  finalColor = fxMain(p);
}`;
}

/** GLSL ES 1.00 fragment for three, where the pass reads a full-screen target. */
export function threeFragment(effect: Effect, pass: EffectShader = effect.shader): string {
  return `
uniform sampler2D map;
uniform vec2 uResolution;
uniform float uTime;
${declarations(pass)}
varying vec2 vUv;

${SRGB_HELPERS}

// The sample arrives in linear space (how Three operates) and the effect needs
// to see sRGB to match Pixi.
vec4 fxSample(vec2 p) {
  vec4 c = texture2D(map, p / max(uResolution, vec2(1.0)));
  return vec4(fx_toSrgb(c.rgb), c.a);
}

${AREA_HELPERS}

${pass.fragment}

void main() {
  vec4 fx_result = fxMain(vUv * uResolution);
  gl_FragColor = vec4(fx_toLinear(fx_result.rgb), fx_result.a);
  #include <colorspace_fragment>
}`;
}
