import * as THREE from 'three';
import { clamp } from '@/lib/motion';
import type { PaperShadowConfig } from './types';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uDir;
varying vec2 vUv;

void main() {
  vec4 sum = texture2D(uSrc, vUv) * 0.227027;
  sum += texture2D(uSrc, vUv + uDir * 1.0) * 0.1945946;
  sum += texture2D(uSrc, vUv - uDir * 1.0) * 0.1945946;
  sum += texture2D(uSrc, vUv + uDir * 2.0) * 0.1216216;
  sum += texture2D(uSrc, vUv - uDir * 2.0) * 0.1216216;
  sum += texture2D(uSrc, vUv + uDir * 3.0) * 0.054054;
  sum += texture2D(uSrc, vUv - uDir * 3.0) * 0.054054;
  sum += texture2D(uSrc, vUv + uDir * 4.0) * 0.016216;
  sum += texture2D(uSrc, vUv - uDir * 4.0) * 0.016216;
  gl_FragColor = sum;
}
`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uMask;
uniform vec2 uOffset;
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec2 uv = vUv - uOffset;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  float m = texture2D(uMask, uv).a;
  float a = clamp(m * uOpacity, 0.0, 1.0);
  if (a <= 0.001) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

/**
 * Screen-space 2D blurred silhouette shadow compositor (MOVO Paper Carousel):
 *  1. Renders visible paper meshes with a flat mask override into a half-res RT
 *  2. Runs separable 9-tap Gaussian blur passes scaled by `blur` px
 *  3. Composites the shifted, tinted silhouette behind the 3D cards (`renderOrder = -1e6`).
 */
export class PaperShadowPass {
  private maskRT: THREE.WebGLRenderTarget;
  private blurRT: THREE.WebGLRenderTarget;
  private maskMat: THREE.MeshBasicMaterial;
  private blurScene: THREE.Scene;
  private compScene: THREE.Scene;
  private blurCam: THREE.OrthographicCamera;
  private blurMat: THREE.ShaderMaterial;
  private compositeQuad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private width = 512;
  private height = 512;

  constructor() {
    this.maskRT = this.makeRT(this.width, this.height);
    this.blurRT = this.makeRT(this.width, this.height);
    this.maskMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
    });

    this.blurScene = new THREE.Scene();
    this.compScene = new THREE.Scene();
    this.blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: {
        uSrc: { value: null },
        uDir: { value: new THREE.Vector2(1 / 512, 0) },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.blurScene.add(new THREE.Mesh(quadGeo, this.blurMat));

    const compMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        uMask: { value: this.maskRT.texture },
        uOffset: { value: new THREE.Vector2(0, 0) },
        uColor: { value: new THREE.Color('#000000') },
        uOpacity: { value: 0.15 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.compositeQuad = new THREE.Mesh(quadGeo, compMat);
    this.compositeQuad.renderOrder = -1e6;
    this.compositeQuad.frustumCulled = false;
    this.compScene.add(this.compositeQuad);
  }

  private makeRT(w: number, h: number): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }

  resize(stageW: number, stageH: number): void {
    const scale = Math.min(1, 512 / Math.max(1, stageW, stageH));
    const w = Math.max(64, Math.round(stageW * scale));
    const h = Math.max(64, Math.round(stageH * scale));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.maskRT.setSize(w, h);
    this.blurRT.setSize(w, h);
  }

  /**
   * Renders the blurred shadow mask from `scene` and draws it behind the 3D scene
   * into `target` before the main color pass.
   */
  renderBehind(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    target: THREE.WebGLRenderTarget,
    stageW: number,
    stageH: number,
    cfg: PaperShadowConfig,
  ): void {
    if (!cfg.enabled || cfg.opacity <= 0.01) return;
    this.resize(stageW, stageH);

    // 1. Render silhouette mask
    const prevOverride = scene.overrideMaterial;
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();
    scene.overrideMaterial = this.maskMat;
    try {
      renderer.setRenderTarget(this.maskRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      renderer.render(scene, camera);
    } finally {
      scene.overrideMaterial = prevOverride;
      renderer.setClearColor(prevClearColor, prevClearAlpha);
    }

    // 2. Separable 9-tap Gaussian blur passes
    const blurPx = clamp(cfg.blur, 0, 60);
    let finalTex = this.maskRT.texture;
    if (blurPx >= 0.75) {
      const stepScale = (blurPx / Math.max(1, Math.min(stageW, stageH))) * 0.45;
      const passes = blurPx > 18 ? 2 : 1;
      for (let p = 0; p < passes; p++) {
        const mult = p === 0 ? 1 : 0.65;
        this.blurMat.uniforms.uSrc.value = this.maskRT.texture;
        this.blurMat.uniforms.uDir.value.set(stepScale * mult, 0);
        renderer.setRenderTarget(this.blurRT);
        renderer.clear(true, false, false);
        renderer.render(this.blurScene, this.blurCam);

        this.blurMat.uniforms.uSrc.value = this.blurRT.texture;
        this.blurMat.uniforms.uDir.value.set(0, stepScale * mult * (stageW / Math.max(1, stageH)));
        renderer.setRenderTarget(this.maskRT);
        renderer.clear(true, false, false);
        renderer.render(this.blurScene, this.blurCam);
      }
      finalTex = this.maskRT.texture;
    }

    // 3. Composite shadow quad onto `target`
    const rad = (cfg.lightAngle * Math.PI) / 180;
    const distNorm = clamp(cfg.distance, 0, 8) * 0.018;
    const u = this.compositeQuad.material.uniforms;
    u.uMask.value = finalTex;
    u.uOffset.value.set(-Math.sin(rad) * distNorm, -Math.cos(rad) * distNorm);
    u.uColor.value.set(cfg.color || '#000000');
    u.uOpacity.value = clamp(cfg.opacity / 100, 0, 1);

    renderer.setRenderTarget(target);
    renderer.render(this.compScene, this.blurCam);
  }

  dispose(): void {
    this.maskRT.dispose();
    this.blurRT.dispose();
    this.maskMat.dispose();
    this.blurMat.dispose();
    this.compositeQuad.geometry.dispose();
    this.compositeQuad.material.dispose();
  }
}
