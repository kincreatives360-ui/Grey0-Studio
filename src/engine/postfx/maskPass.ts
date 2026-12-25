import { GLSL3, ShaderMaterial, Vector2 } from 'three';

export const GREY0_MASK_FRAGMENT = `precision highp float;
uniform sampler2D uGrey0Original;
uniform sampler2D uGrey0Effect;
uniform sampler2D uGrey0Mask;
uniform vec2 uGrey0Resolution;
in vec2 vUv;
out vec4 outColor;
void main(){vec4 a=texture(uGrey0Original,vUv);vec4 b=texture(uGrey0Effect,vUv);float m=texture(uGrey0Mask,vUv).r;outColor=mix(a,b,m);}`;

export function createGrey0MaskMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: 'out vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: GREY0_MASK_FRAGMENT,
    uniforms: { uGrey0Original: { value: null }, uGrey0Effect: { value: null }, uGrey0Mask: { value: null }, uGrey0Resolution: { value: new Vector2(1, 1) } },
    depthTest: false, depthWrite: false, toneMapped: false,
  });
}
