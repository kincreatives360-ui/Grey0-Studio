export interface Grey0ColorSettings {
  exposure?: number;
  contrast?: number;
  temperature?: number;
  saturation?: number;
  toneMapping?: 'none' | 'reinhard' | 'aces' | 'neutral';
}

export function applyGrey0ColorSettings(settings: Grey0ColorSettings): { exposure: number; contrast: number; temperature: number; saturation: number; toneMapping: NonNullable<Grey0ColorSettings['toneMapping']> } {
  return {
    exposure: Math.max(0.1, Math.min(8, settings.exposure ?? 1)),
    contrast: Math.max(0, Math.min(3, settings.contrast ?? 1)),
    temperature: Math.max(-1, Math.min(1, settings.temperature ?? 0)),
    saturation: Math.max(0, Math.min(2, settings.saturation ?? 1)),
    toneMapping: settings.toneMapping ?? 'aces',
  };
}
import { ShaderMaterial, Vector2 } from 'three';

export function createGrey0ColorMaterial(width: number, height: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uGrey0InputTexture: { value: null }, uGrey0Mask: { value: null }, uGrey0HasMask: { value: 0 }, uGrey0Resolution: { value: new Vector2(width, height) }, uGrey0Exposure: { value: 1 }, uGrey0Contrast: { value: 1 }, uGrey0Temperature: { value: 0 }, uGrey0Saturation: { value: 1 }, uGrey0ToneMode: { value: 2 } },
    vertexShader: 'varying vec2 vGrey0Uv;void main(){vGrey0Uv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform sampler2D uGrey0InputTexture,uGrey0Mask;uniform float uGrey0HasMask,uGrey0Exposure,uGrey0Contrast,uGrey0Temperature,uGrey0Saturation,uGrey0ToneMode;varying vec2 vGrey0Uv;void main(){vec4 c=texture2D(uGrey0InputTexture,vGrey0Uv);vec3 rgb=c.rgb*exp2(uGrey0Exposure);rgb=(rgb-.5)*uGrey0Contrast+.5;rgb*=vec3(1.0+uGrey0Temperature*.12,1.0,1.0-uGrey0Temperature*.12);float l=dot(rgb,vec3(.2126,.7152,.0722));rgb=mix(vec3(l),rgb,uGrey0Saturation);if(uGrey0ToneMode>1.5)rgb=rgb/(1.0+max(rgb,vec3(0.0)));else if(uGrey0ToneMode>.5)rgb=rgb/(1.0+rgb);vec4 graded=vec4(clamp(rgb,0.0,1.0),c.a);float m=uGrey0HasMask>.5?texture2D(uGrey0Mask,vGrey0Uv).r:1.0;gl_FragColor=mix(c,graded,m);}`,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
}
