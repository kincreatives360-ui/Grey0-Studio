import { GLSL3, ShaderMaterial, Vector2 } from 'three';
import type { Grey0Frame } from '../ir/types';
import { GREY0_FS_FLARE } from '../materials/Grey0FlareShader';
import { GREY0_FS_POST } from '../materials/Grey0PostShader';

export const GREY0_OPTICAL_POST_PASS_ID = 'grey0-optical-post';
export const GREY0_OPTICAL_FLARE_PASS_ID = 'grey0-optical-flare';

export function createGrey0DepthOfFieldMaterial(depthTexture: unknown, width: number, height: number): ShaderMaterial {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: 'out vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `precision highp float;
      uniform sampler2D uGrey0InputTexture; uniform sampler2D uGrey0DepthTexture; uniform sampler2D uGrey0Mask;
      uniform vec2 uGrey0Resolution; uniform float uGrey0Near; uniform float uGrey0Far;
      uniform float uGrey0FocusDistance; uniform float uGrey0Strength;
      uniform float uGrey0TiltShift; uniform float uGrey0TiltCenter; uniform float uGrey0TiltBand;
      uniform float uGrey0BokehMode; uniform float uGrey0HasMask;
      in vec2 vUv; out vec4 outColor;
      float grey0LinearDepth(float d){float z=d*2.0-1.0;return (2.0*uGrey0Near*uGrey0Far)/(uGrey0Far+uGrey0Near-z*(uGrey0Far-uGrey0Near));}
      void main(){vec4 center=texture(uGrey0InputTexture,vUv);float depth=grey0LinearDepth(texture(uGrey0DepthTexture,vUv).x);float coc=clamp(abs(depth-uGrey0FocusDistance)/max(uGrey0FocusDistance,0.05)*uGrey0Strength,0.0,1.0);if(uGrey0TiltShift>0.5){float band=smoothstep(uGrey0TiltBand*0.5,uGrey0TiltBand*1.5,abs(vUv.y-uGrey0TiltCenter));coc=clamp(mix(band*uGrey0Strength,coc,0.35),0.0,1.0);}vec2 px=1.0/max(uGrey0Resolution,vec2(1.0));vec4 sum=center*(uGrey0BokehMode>0.5?0.6:2.0);float w=(uGrey0BokehMode>0.5?0.6:2.0);for(int i=0;i<8;i++){float a=float(i)*0.785398;vec2 o=vec2(cos(a),sin(a))*px*4.0*coc;float ringW=uGrey0BokehMode>0.5?1.4:1.0;sum+=(texture(uGrey0InputTexture,vUv+o)+texture(uGrey0InputTexture,vUv-o))*ringW;w+=2.0*ringW;}vec4 blurred=mix(center,sum/w,coc);float mask=uGrey0HasMask>0.5?texture(uGrey0Mask,vUv).r:1.0;outColor=mix(center,blurred,mask);}`,
    uniforms: {
      uGrey0InputTexture: { value: null }, uGrey0DepthTexture: { value: depthTexture }, uGrey0Mask: { value: null },
      uGrey0Resolution: { value: new Vector2(width, height) },
      uGrey0Near: { value: 0.1 }, uGrey0Far: { value: 100 }, uGrey0FocusDistance: { value: 10 }, uGrey0Strength: { value: 0.6 },
      uGrey0TiltShift: { value: 0 }, uGrey0TiltCenter: { value: 0.5 }, uGrey0TiltBand: { value: 0.18 },
      uGrey0BokehMode: { value: 0 }, uGrey0HasMask: { value: 0 },
    },
    depthTest: false, depthWrite: false, toneMapped: false,
  });
}

const GREY0_FULLSCREEN_VERTEX_SHADER = `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export function createGrey0OpticalPostMaterial(sceneTexture: unknown, width: number, height: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uGrey0Scene: { value: sceneTexture }, uGrey0Label: { value: sceneTexture }, uGrey0Res: { value: new Vector2(width, height) },
      uGrey0Seed: { value: 0 }, uGrey0AlphaOut: { value: 1 }, uGrey0LabelOn: { value: 0 }, uGrey0LabelBlend: { value: 0 },
      uGrey0Edge: { value: [0, 0, 0, 0] }, uGrey0EW: { value: 0.27 }, uGrey0ER: { value: 0.55 }, uGrey0ED: { value: 0.6 },
      uGrey0ES: { value: 0.45 }, uGrey0EF: { value: 0 }, uGrey0EH: { value: 0.3 }, uGrey0EB: { value: 0.35 }, uGrey0EX: { value: 0 },
      uGrey0ECurve: { value: 0 }, uGrey0EdgeTint: { value: [1, 1, 1] }, uGrey0LensOn: { value: 0 }, uGrey0LensMode: { value: 0 },
      uGrey0LensC: { value: [0.5, 0.5] }, uGrey0LensS: { value: [0.31, 0.15] }, uGrey0LensR: { value: 1 },
      uGrey0LensRef: { value: 0.55 }, uGrey0LensFrost: { value: 0 }, uGrey0LensDisp: { value: 0.55 }, uGrey0LensBevel: { value: 0.05 },
      uGrey0LensHi: { value: 0.85 }, uGrey0LensMag: { value: 0.03 }, uGrey0LensShadow: { value: 0.55 }, uGrey0LensTintA: { value: 0.04 },
      uGrey0LensTint: { value: [1, 1, 1] }, uGrey0Grain: { value: 0 }, uGrey0Vig: { value: 0 }, uGrey0Bloom: { value: 0 },
      uGrey0Chroma: { value: 0 }, uGrey0Contrast: { value: 1 }, uGrey0Sat: { value: 1 }, uGrey0EdgeBlur: { value: 0 }, uGrey0Exposure: { value: 1 },
    },
    vertexShader: GREY0_FULLSCREEN_VERTEX_SHADER,
    fragmentShader: GREY0_FS_POST,
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

export function updateGrey0OpticalPostMaterial(material: ShaderMaterial, frame: Grey0Frame): void {
  const uniforms = material.uniforms;
  const post = frame.postFx as Record<string, any>;
  uniforms.uGrey0Res.value.set(frame.viewport.width, frame.viewport.height);
  uniforms.uGrey0AlphaOut.value = frame.background.transparent ? 1 : 0;
  uniforms.uGrey0Seed.value = Math.floor(frame.timeSec * 60) % 997;
  uniforms.uGrey0Edge.value = post.edge ?? [0, 0, 0, 0];
  uniforms.uGrey0EW.value = post.edgeWidth ?? 0.27;
  uniforms.uGrey0ER.value = post.edgeRefraction ?? 0.55;
  uniforms.uGrey0ED.value = post.edgeDispersion ?? 0.6;
  uniforms.uGrey0ES.value = post.edgeSoften ?? 0.45;
  uniforms.uGrey0EF.value = post.edgeFeather ?? 0;
  uniforms.uGrey0EH.value = post.edgeHighlight ?? 0.3;
  uniforms.uGrey0EB.value = post.edgeBulge ?? 0.35;
  uniforms.uGrey0EX.value = post.edgeStretch ?? 0;
  uniforms.uGrey0ECurve.value = post.edgeCurve ?? 0;
  uniforms.uGrey0EdgeTint.value = post.edgeTint ?? [1, 1, 1];
  uniforms.uGrey0LensOn.value = post.lensEnabled ? 1 : 0;
  uniforms.uGrey0LensMode.value = typeof post.lensMode === 'number'
    ? post.lensMode
    : post.lensMode === 'hole' ? 1 : 0;
  uniforms.uGrey0LensC.value = post.lensCenter ?? [0.5, 0.5];
  uniforms.uGrey0LensS.value = post.lensSize ?? [0.31, 0.15];
  uniforms.uGrey0LensR.value = post.lensRoundness ?? 1;
  uniforms.uGrey0LensRef.value = post.lensRefraction ?? 0.55;
  uniforms.uGrey0LensFrost.value = post.lensFrost ?? 0;
  uniforms.uGrey0LensDisp.value = post.lensDispersion ?? 0.55;
  uniforms.uGrey0LensBevel.value = post.lensBevel ?? 0.05;
  uniforms.uGrey0LensHi.value = post.lensHighlight ?? 0.85;
  uniforms.uGrey0LensMag.value = post.lensMagnify ?? 0.03;
  uniforms.uGrey0LensShadow.value = post.lensShadow ?? 0.55;
  uniforms.uGrey0LensTint.value = post.lensTint ?? [1, 1, 1];
  uniforms.uGrey0LensTintA.value = post.lensTintAmount ?? 0.04;
  uniforms.uGrey0Grain.value = post.grain ?? 0;
  uniforms.uGrey0Vig.value = post.vignette ?? 0;
  uniforms.uGrey0Bloom.value = post.bloom ?? 0;
  uniforms.uGrey0Chroma.value = post.chroma ?? 0;
  uniforms.uGrey0Contrast.value = post.contrast ?? 1;
  uniforms.uGrey0Sat.value = post.saturation ?? 1;
  uniforms.uGrey0Exposure.value = post.exposure ?? 1;
  uniforms.uGrey0EdgeBlur.value = post.edgeBlur ?? 0;
}

export function createGrey0OpticalFlareMaterial(sceneTexture: unknown, width: number, height: number): ShaderMaterial {
  const uniforms: Record<string, { value: unknown }> = {
    uGrey0Res: { value: new Vector2(width, height) },
    uGrey0C: { value: [width / 2, height / 2] }, uGrey0H: { value: [width * 0.35, height * 0.35] },
    uGrey0R: { value: 12 }, uGrey0W: { value: 0 }, uGrey0Dir: { value: 1 }, uGrey0Shadow: { value: 0 },
    uGrey0Border: { value: 0 }, uGrey0EdgeSh: { value: 0 }, uGrey0Chroma: { value: 0 }, uGrey0BlurSp: { value: 0 },
    uGrey0Rim: { value: 0 }, uGrey0NewTop: { value: 1 }, uGrey0AmpO: { value: 0 }, uGrey0SpO: { value: 0.09 },
    uGrey0BlurO: { value: 0 }, uGrey0RimO: { value: 0 }, uGrey0AmpN: { value: 0 }, uGrey0SpN: { value: 0.09 },
    uGrey0BlurN: { value: 0 }, uGrey0RimN: { value: 0 }, uGrey0Lv: { value: [width * 0.08, width * 0.16, width * 0.24] },
  };
  for (const channel of ['A', 'B']) {
    for (let level = 0; level < 4; level += 1) uniforms[`uGrey0Tex${channel}${level}`] = { value: sceneTexture };
  }
  return new ShaderMaterial({
    uniforms,
    vertexShader: GREY0_FULLSCREEN_VERTEX_SHADER,
    fragmentShader: GREY0_FS_FLARE,
    glslVersion: GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

export function updateGrey0OpticalFlareMaterial(
  material: ShaderMaterial,
  frame: Grey0Frame,
  resolveTexture?: (assetId: string) => unknown,
): void {
  if (!frame.flare) return;
  const flare = frame.flare as Record<string, any>;
  const uniforms = material.uniforms;
  const width = frame.viewport.width;
  const height = frame.viewport.height;
  const cardWidth = Math.min((flare.width ?? 0.9) * width, 0.7 * width);
  const cardHeight = cardWidth / (width / height);
  uniforms.uGrey0Res.value.set(width, height);
  uniforms.uGrey0C.value = [width / 2, height / 2];
  uniforms.uGrey0H.value = [cardWidth / 2, cardHeight / 2];
  if (typeof flare.cornerRadius === 'number') {
    uniforms.uGrey0R.value = flare.cornerRadius * Math.min(cardWidth, cardHeight);
  }
  if (typeof flare.border === 'number') uniforms.uGrey0Border.value = flare.border;
  uniforms.uGrey0W.value = flare.sweepProgress ?? 0;
  uniforms.uGrey0Dir.value = flare.direction ?? 1;
  uniforms.uGrey0EdgeSh.value = flare.edgeShadow ?? 0;
  uniforms.uGrey0Chroma.value = flare.chromaticDispersion ?? 0;
  uniforms.uGrey0Rim.value = flare.rim ?? 0;
  uniforms.uGrey0AmpO.value = (flare.spread ?? 0) * (1 - (flare.sweepProgress ?? 0));
  uniforms.uGrey0AmpN.value = (flare.spread ?? 0) * (flare.sweepProgress ?? 0);
  uniforms.uGrey0NewTop.value = (flare.sweepProgress ?? 0) >= 0.5 ? 1 : 0;
  if (resolveTexture) {
    const texA = typeof flare.assetA === 'string' ? resolveTexture(flare.assetA) : null;
    const texB = typeof flare.assetB === 'string' ? resolveTexture(flare.assetB) : null;
    for (let level = 0; level < 4; level += 1) {
      if (texA && uniforms[`uGrey0TexA${level}`]) uniforms[`uGrey0TexA${level}`].value = texA;
      if (texB && uniforms[`uGrey0TexB${level}`]) uniforms[`uGrey0TexB${level}`].value = texB;
    }
  }
}
