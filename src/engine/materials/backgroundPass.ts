import { GREY0_SHADER_COMMON } from './Grey0ShaderCommon';
import { GLSL3, ShaderMaterial, Vector2 } from 'three';

export const GREY0_FS_BACKGROUND = `
precision highp float;
uniform vec2 uGrey0Res;
uniform int uGrey0Mode;
uniform vec3 uGrey0C0, uGrey0C1, uGrey0C2, uGrey0C3;
uniform float uGrey0Phase, uGrey0Cycles, uGrey0Scale, uGrey0Angle, uGrey0Amt;
uniform sampler2D uGrey0BgTex;
uniform int uGrey0BgTexOn;
out vec4 o;
${GREY0_SHADER_COMMON}
const float TAU = 6.2831853;
// periodic so every background loops seamlessly with the animation
float wave(vec2 p, float a){ return sin(p.x * 1.7 + cos(a) * 1.3 + sin(p.y * 2.1 + a)) * .5 + .5; }
void main(){
  vec2 uv = gl_FragCoord.xy / uGrey0Res;
  float asp = uGrey0Res.x / uGrey0Res.y;
  vec2 p = (uv - .5) * vec2(asp, 1.);
  float A = TAU * uGrey0Phase * uGrey0Cycles;
  vec3 c = uGrey0C0;
  if (uGrey0Mode == 1){ vec2 d = vec2(cos(uGrey0Angle), sin(uGrey0Angle)); c = mix(uGrey0C0, uGrey0C1, smoothstep(-.7, .7, dot(p, d))); }
  else if (uGrey0Mode == 2){ float r = length(p - vec2(0., .55)); c = mix(uGrey0C1, uGrey0C0, smoothstep(0., 1.15 * uGrey0Scale, r)); }
  else if (uGrey0Mode == 3){
    vec3 acc = uGrey0C0 * .6; float ws = .6;
    for (int k = 0; k < 3; k++){
      float fk = float(k);
      vec2 cpos = vec2(cos(A + fk * 2.1) * .45 * asp * .6, sin(A * (fk == 1. ? -1. : 1.) + fk * 1.7) * .35);
      float w = exp(-dot(p - cpos, p - cpos) / (.12 * uGrey0Scale));
      acc += (k == 0 ? uGrey0C1 : k == 1 ? uGrey0C2 : uGrey0C3) * w * 1.6; ws += w * 1.6;
    }
    c = acc / ws;
  }
  else if (uGrey0Mode == 4){
    c = uGrey0C0;
    for (int k = 0; k < 3; k++){
      float fk = float(k);
      float y = .15 + fk * .12 + .1 * sin(p.x * (2. + fk) + A + fk) + .05 * sin(p.x * 5. - A * 2. + fk * 3.);
      float band = exp(-pow((p.y - y) / (.09 + .05 * fk), 2.)) * (.6 + .4 * sin(p.x * 3. + A + fk));
      c += (k == 0 ? uGrey0C1 : k == 1 ? uGrey0C2 : uGrey0C3) * band * .8 * uGrey0Amt;
    }
    c = mix(c, c * .6, smoothstep(.2, -.6, p.y));
  }
  else if (uGrey0Mode == 5 || uGrey0Mode == 6){
    float cell = 48. * uGrey0Scale * uGrey0Res.y / 1080.;
    vec2 g = gl_FragCoord.xy / cell + vec2(.5);
    vec2 fr = fract(g), dl = min(fr, 1. - fr) * cell;
    float lw = max(1., uGrey0Res.y / 1080.);
    float line = uGrey0Mode == 5 ? 1. - smoothstep(0., lw, min(dl.x, dl.y)) : 0.;
    float dotm = uGrey0Mode == 6 ? 1. - smoothstep(.07, .07 + 1.5 / cell, length(fr - .5)) : 0.;
    float fade = 1. - smoothstep(.2, .9, length(p));
    c = mix(uGrey0C0, uGrey0C1, max(line, dotm) * .55 * uGrey0Amt * (.35 + .65 * fade));
    c += uGrey0C2 * .18 * exp(-dot(p, p) * 2.5);
  }
  else if (uGrey0Mode == 7){
    float h = .5 * sin(p.x * 2.4 + cos(A) * .8) + p.y * .7 + .12 * sin(p.y * 6. + A) + .1 * cos(A);
    vec3 holo = hue(fract(h)) * .5 + .5;
    c = mix(uGrey0C0, holo, .55 * uGrey0Amt);
  }
  else if (uGrey0Mode == 8){
    float cone = exp(-pow(p.x / (.25 + (.55 - uv.y) * .5), 2.)) * smoothstep(-.2, 1., uv.y);
    c = uGrey0C0 + uGrey0C1 * cone * .7 * uGrey0Amt;
    c += uGrey0C1 * .25 * exp(-pow((uv.y - .18) / .1, 2.)) * exp(-p.x * p.x * 3.);
  }
  else if (uGrey0Mode == 9){
    float v = wave(p * 3. * uGrey0Scale, A) + wave(p.yx * 2.3 * uGrey0Scale + 1.3, -A + 1.) + wave(p * 4.1 * uGrey0Scale - 2., A * 2.);
    v /= 3.;
    c = mix(mix(uGrey0C0, uGrey0C1, smoothstep(.2, .55, v)), uGrey0C2, smoothstep(.55, .85, v));
  }
  if (uGrey0BgTexOn == 1) {
    vec4 bgSample = texture(uGrey0BgTex, vec2(uv.x, 1.0 - uv.y));
    c = mix(c, bgSample.rgb, bgSample.a);
  }
  c += (hash12(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(c, 1.);
}
`;

export function createGrey0BackgroundMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uGrey0Res: { value: new Vector2(1, 1) },
      uGrey0Mode: { value: 0 },
      uGrey0C0: { value: [0.09, 0.1, 0.12] },
      uGrey0C1: { value: [0.2, 0.24, 0.3] },
      uGrey0C2: { value: [0.32, 0.36, 0.45] },
      uGrey0C3: { value: [0.54, 0.57, 0.62] },
      uGrey0Phase: { value: 0 },
      uGrey0Cycles: { value: 1 },
      uGrey0Scale: { value: 1 },
      uGrey0Angle: { value: 0.5934 },
      uGrey0Amt: { value: 1 },
      uGrey0BgTex: { value: null },
      uGrey0BgTexOn: { value: 0 },
    },
    vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: GREY0_FS_BACKGROUND,
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

