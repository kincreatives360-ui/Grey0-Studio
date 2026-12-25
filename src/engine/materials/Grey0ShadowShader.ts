import { GREY0_SHADER_COMMON } from './Grey0ShaderCommon';

export const GREY0_FS_SHADOW = `
precision highp float;
in vec2 vUV, vLocal; in vec3 vN, vW;
uniform vec2 uGrey0Size; uniform float uGrey0Radius, uGrey0Soft, uGrey0Alpha; uniform vec3 uGrey0Color;
out vec4 o;
${GREY0_SHADER_COMMON}
void main(){
  float d = sdRoundBox(vLocal, uGrey0Size * .5, uGrey0Radius);
  float a = uGrey0Alpha * (1. - smoothstep(-uGrey0Soft, uGrey0Soft, d));
  o = vec4(uGrey0Color * a, a);
}
`;

