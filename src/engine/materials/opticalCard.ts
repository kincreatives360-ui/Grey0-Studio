import {
  DoubleSide,
  GLSL3,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
} from 'three';
import { GREY0_FS_CARD } from './Grey0CardShader';
import { GREY0_FS_SHADOW } from './Grey0ShadowShader';
import { GREY0_FS_SIDE } from './Grey0SideShader';

export const GREY0_OPTICAL_CARD_MATERIAL_ID = 'grey0-optical-card';
export const GREY0_CONTACT_SHADOW_MATERIAL_ID = 'grey0-contact-shadow';

const GREY0_OPTICAL_CARD_VERTEX_SHADER = `
  uniform vec2 uGrey0Size;
  out vec2 vUV;
  out vec2 vLocal;
  out vec3 vN;
  out vec3 vW;
  void main(){
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vUV = vec2(uv.x, 1.0 - uv.y);
    vLocal = vec2((uv.x - 0.5) * uGrey0Size.x, (uv.y - 0.5) * uGrey0Size.y);
    vN = normalize(mat3(modelMatrix) * normal);
    vW = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export function createGrey0OpticalCardMaterial(texture: Texture, width: number, height: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uGrey0T0: { value: texture }, uGrey0T1: { value: texture }, uGrey0T2: { value: texture }, uGrey0T3: { value: texture },
      uGrey0Size: { value: new Vector2(width, height) },
      uGrey0Radius: { value: 0.1 }, uGrey0Opacity: { value: 1 }, uGrey0Blur: { value: 0 }, uGrey0Shade: { value: 0 },
      uGrey0Border: { value: 0 }, uGrey0Glare: { value: 0 }, uGrey0GlareP: { value: 0 }, uGrey0BackMix: { value: 1 },
      uGrey0Bright: { value: 1 }, uGrey0GlassW: { value: 0 }, uGrey0GlassR: { value: 0.5 }, uGrey0GlassD: { value: 0.2 },
      uGrey0Weave: { value: 0 }, uGrey0FabricSheen: { value: 0 }, uGrey0Cam: { value: new Vector3(0, 0, 3) },
      uGrey0Squircle: { value: 0 }, uGrey0StrokeW: { value: 0 }, uGrey0StrokeCol: { value: [0, 0, 0] },
      uGrey0StrokeA: { value: 1 }, uGrey0StrokePos: { value: 0 }, uGrey0Mirror: { value: 0 },
      uGrey0BackHide: { value: 0 }, uGrey0MediaGlow: { value: 0 },
      uGrey0BackCol: { value: [0.1, 0.1, 0.12] }, uGrey0Tint: { value: [1, 1, 1] }, uGrey0TintA: { value: 0 }, uGrey0Crumple: { value: 0 },
    },
    vertexShader: GREY0_OPTICAL_CARD_VERTEX_SHADER,
    fragmentShader: GREY0_FS_CARD,
    glslVersion: GLSL3,
    side: DoubleSide,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    toneMapped: false,
  });
}

export function createGrey0OpticalSideMaterial(color = 0x7d8fa4): ShaderMaterial {
  const edge = new Vector3(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
  return new ShaderMaterial({
    uniforms: {
      uGrey0Cam: { value: new Vector3(0, 0, 3) },
      uGrey0EdgeCol: { value: edge },
      uGrey0Opacity: { value: 1 },
      uGrey0Bright: { value: 1 },
    },
    vertexShader: `out vec3 vN; out vec3 vW; void main(){ vec4 worldPosition=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vW=worldPosition.xyz; gl_Position=projectionMatrix*viewMatrix*worldPosition; }`,
    fragmentShader: GREY0_FS_SIDE,
    glslVersion: GLSL3,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    toneMapped: false,
  });
}

export function createGrey0ContactShadowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uGrey0Size: { value: new Vector2(1.25, 1.65) },
      uGrey0Radius: { value: 0.1 },
      uGrey0Soft: { value: 0.16 },
      uGrey0Alpha: { value: 0.24 },
      uGrey0Color: { value: [0, 0, 0] },
    },
    vertexShader: `out vec2 vUV; out vec2 vLocal; out vec3 vN; out vec3 vW; void main(){ vec4 worldPosition = modelMatrix * vec4(position,1.0); vUV=uv; vLocal=position.xy; vN=normal; vW=worldPosition.xyz; gl_Position=projectionMatrix*viewMatrix*worldPosition; }`,
    fragmentShader: GREY0_FS_SHADOW,
    glslVersion: GLSL3,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}

export const GREY0_OPTICAL_SIDE_FRAGMENT_SHADER = GREY0_FS_SIDE;
