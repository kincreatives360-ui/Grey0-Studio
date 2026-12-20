import { COMMON } from './common.glsl';

export const FS_SHADOW = `#version 300 es
precision highp float;
in vec2 vUV, vLocal; in vec3 vN, vW;
uniform vec2 uSize; uniform float uRadius, uSoft, uAlpha; uniform vec3 uColor;
out vec4 o;
${COMMON}
void main(){
  float d = sdRoundBox(vLocal, uSize * .5, uRadius);
  float a = uAlpha * (1. - smoothstep(-uSoft, uSoft, d));
  o = vec4(uColor * a, a);
}
`;