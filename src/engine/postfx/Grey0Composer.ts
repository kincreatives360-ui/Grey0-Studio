import {
  BufferGeometry,
  DepthFormat,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type TextureDataType,
  type WebGLRenderer,
} from 'three';
import { GREY0_ENGINE_DEFAULTS } from '../constants';
import type { Grey0Frame } from '../ir/types';
import { createGrey0BackgroundMaterial } from '../materials/backgroundPass';
import { createGrey0LiquidGlassMaterial } from '../materials/liquidGlass';
import { createGrey0DepthOfFieldMaterial, createGrey0OpticalFlareMaterial, createGrey0OpticalPostMaterial, updateGrey0OpticalFlareMaterial, updateGrey0OpticalPostMaterial } from './opticalPass';
import { createGrey0EffectMaterial, findGrey0Effect, grey0EffectId } from './effectPass';
import { sortGrey0PostPasses } from './stylizePass';
import { applyGrey0ColorSettings, createGrey0ColorMaterial } from './colorPass';

export interface Grey0ComposerDiagnostics {
  framebufferStatus: 'complete' | 'incomplete';
  renderTargetStatuses: { opaque: 'complete' | 'incomplete'; refraction: 'complete' | 'incomplete'; composite: 'complete' | 'incomplete' };
  colorFormat: number;
  colorType: number;
  depthTextureFormat: number;
  depthTextureType: number;
  depthTextureAttached: boolean;
  depthTextureSamples: number;
  refractionMipmaps: boolean;
  passOrder: string[];
  glError: number;
}

const GREY0_FULLSCREEN_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GREY0_BLIT_FRAGMENT_SHADER = `
  uniform sampler2D uGrey0InputTexture;
  varying vec2 vUv;
  void main() {
    gl_FragColor = texture2D(uGrey0InputTexture, vUv);
  }
`;

export class Grey0Composer {
  private readonly renderTargets = new Set<WebGLRenderTarget>();
  private readonly effectMaterials = new Map<string, ShaderMaterial>();
  private readonly masks = new Map<string, import('three').Texture>();
  private readonly ownedMaterials = new Set<Material>();
  private readonly ownedGeometries = new Set<BufferGeometry>();
  private readonly blitScene = new Scene();
  private readonly backgroundScene = new Scene();
  private readonly postScene = new Scene();
  private readonly flareScene = new Scene();
  private readonly blitCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blitMaterial: ShaderMaterial;
  private readonly blitGeometry: PlaneGeometry;
  private readonly blitQuad: Mesh;
  private readonly backgroundMaterial: ShaderMaterial;
  private readonly postMaterial: ShaderMaterial;
  private readonly postQuad: Mesh;
  private readonly flareMaterial: ShaderMaterial;
  private readonly flareQuad: Mesh;
  private opaqueTarget: WebGLRenderTarget;
  private refractionTarget: WebGLRenderTarget;
  private compositeTarget: WebGLRenderTarget;
  private postTargetA: WebGLRenderTarget;
  private postTargetB: WebGLRenderTarget;
  private width = 1;
  private height = 1;
  private backgroundAlpha = 0;
  private backgroundColor: number = GREY0_ENGINE_DEFAULTS.backgroundColor;
  private backgroundFrame: Grey0Frame['background'] | null = null;
  private backgroundImage: import('three').Texture | null = null;
  private framebufferStatus: 'complete' | 'incomplete' = 'incomplete';
  private renderTargetStatuses: Grey0ComposerDiagnostics['renderTargetStatuses'] = {
    opaque: 'incomplete',
    refraction: 'incomplete',
    composite: 'incomplete',
  };
  private colorType: TextureDataType = UnsignedByteType;
  private depthTextureSamples = 0;
  private passOrder: string[] = [];
  private disposed = false;

  constructor(private readonly renderer: WebGLRenderer) {
    this.blitGeometry = new PlaneGeometry(2, 2);
    this.blitMaterial = new ShaderMaterial({
      uniforms: { uGrey0InputTexture: { value: null } },
      vertexShader: GREY0_FULLSCREEN_VERTEX_SHADER,
      fragmentShader: GREY0_BLIT_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
    });
    this.ownedGeometries.add(this.blitGeometry);
    this.ownedMaterials.add(this.blitMaterial);
    this.blitGeometry.addEventListener('dispose', () => this.ownedGeometries.delete(this.blitGeometry));
    this.blitMaterial.addEventListener('dispose', () => this.ownedMaterials.delete(this.blitMaterial));
    this.blitQuad = new Mesh(this.blitGeometry, this.blitMaterial);
    this.blitScene.add(this.blitQuad);
    this.backgroundMaterial = createGrey0BackgroundMaterial();
    this.backgroundScene.add(new Mesh(this.blitGeometry, this.backgroundMaterial));
    this.ownedMaterials.add(this.backgroundMaterial);
    this.backgroundMaterial.addEventListener('dispose', () => this.ownedMaterials.delete(this.backgroundMaterial));

    this.colorType = this.probeColorType();
    this.opaqueTarget = this.createRenderTarget(this.colorType, true, true);
    this.refractionTarget = this.createRenderTarget(this.colorType, false, true);
    this.compositeTarget = this.createRenderTarget(this.colorType, true, true);
    this.postTargetA = this.createRenderTarget(this.colorType, false, false);
    this.postTargetB = this.createRenderTarget(this.colorType, false, false);
    this.postMaterial = createGrey0OpticalPostMaterial(this.compositeTarget.texture, 1, 1);
    this.postQuad = new Mesh(this.blitGeometry, this.postMaterial);
    this.postScene.add(this.postQuad);
    this.flareMaterial = createGrey0OpticalFlareMaterial(this.refractionTarget.texture, 1, 1);
    this.flareQuad = new Mesh(this.blitGeometry, this.flareMaterial);
    this.flareScene.add(this.flareQuad);
    for (const material of [this.postMaterial, this.flareMaterial]) {
      this.ownedMaterials.add(material);
      material.addEventListener('dispose', () => this.ownedMaterials.delete(material));
    }
    this.resize(1, 1);
  }

  createLiquidGlassMaterial(): ShaderMaterial {
    this.assertActive();
    const material = createGrey0LiquidGlassMaterial(this.refractionTarget.texture, this.opaqueTarget.depthTexture, this.width, this.height);
    this.ownedMaterials.add(material);
    material.addEventListener('dispose', () => this.ownedMaterials.delete(material));
    return material;
  }

  setBackground(color: number, alpha: number): void {
    this.assertActive();
    this.backgroundColor = color;
    this.backgroundAlpha = Math.max(0, Math.min(1, alpha));
    this.backgroundFrame = null;
  }

  setBackgroundFrame(background: Grey0Frame['background']): void {
    this.assertActive();
    this.backgroundFrame = background;
    this.backgroundAlpha = background.transparent ? 0 : 1;
  }

  resize(width: number, height: number): void {
    this.assertActive();
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.opaqueTarget.setSize(this.width, this.height);
    this.refractionTarget.setSize(this.width, this.height);
    this.compositeTarget.setSize(this.width, this.height);
    this.postTargetA.setSize(this.width, this.height);
    this.postTargetB.setSize(this.width, this.height);
    for (const material of this.ownedMaterials) {
      const resolution = (material as ShaderMaterial).uniforms?.uResolution?.value;
      if (resolution instanceof Vector2) resolution.set(this.width, this.height);
    }
    this.checkRenderTargets();
  }

  render(
    opaqueScene: Scene,
    transmissiveScene: Scene,
    camera: Camera,
    timeSec: number,
    frame?: Grey0Frame,
    resolveTexture?: (assetId: string) => unknown,
  ): void {
    this.assertActive();
    this.passOrder = [];
    this.depthTextureSamples = 0;
    this.renderer.autoClear = false;

    this.renderer.setClearColor(this.backgroundColor, this.backgroundAlpha);
    this.renderer.setRenderTarget(this.opaqueTarget);
    this.renderer.clear(true, true, true);
    if (this.backgroundFrame && !this.backgroundFrame.transparent) {
      const bgShaderId = this.backgroundFrame.shaderId;
      const bgEffect = bgShaderId
        ? (findGrey0Effect(grey0EffectId(bgShaderId)) ?? findGrey0Effect(bgShaderId))
        : undefined;
      if (bgEffect) {
        const bgKey = `bg|${bgEffect.meta.id}`;
        let bgMat = this.effectMaterials.get(bgKey);
        if (!bgMat) {
          bgMat = createGrey0EffectMaterial(
            bgEffect,
            { id: grey0EffectId(bgEffect.meta.id), enabled: true, order: -1, parameters: this.backgroundFrame.shaderValues ?? {} },
            this.width,
            this.height,
            timeSec,
          );
          this.effectMaterials.set(bgKey, bgMat);
          this.ownedMaterials.add(bgMat);
          bgMat.addEventListener('dispose', () => this.ownedMaterials.delete(bgMat!));
        }
        const values = Object.fromEntries(bgEffect.controls.map((control) => [control.key, control.default]));
        Object.assign(values, this.backgroundFrame.shaderValues ?? {});
        const mapped = bgEffect.shader.uniforms(values, { width: this.width, height: this.height, time: timeSec });
        bgMat.uniforms.uGrey0Resolution.value.set(this.width, this.height);
        bgMat.uniforms.uGrey0TimeSec.value = timeSec;
        for (const [name, value] of Object.entries(mapped)) {
          const uName = name.replace(/^u/, 'uGrey0');
          if (bgMat.uniforms[uName]) bgMat.uniforms[uName].value = value;
        }
        this.postQuad.material = bgMat;
        this.renderer.render(this.postScene, this.blitCamera);
      } else {
        const uniforms = this.backgroundMaterial.uniforms;
        uniforms.uGrey0Res.value.set(this.width, this.height);
        uniforms.uGrey0Mode.value = this.backgroundFrame.mode;
        const colors = this.backgroundFrame.colors;
        uniforms.uGrey0C0.value = colors[0] ?? [0.09, 0.1, 0.12];
        uniforms.uGrey0C1.value = colors[1] ?? uniforms.uGrey0C0.value;
        uniforms.uGrey0C2.value = colors[2] ?? uniforms.uGrey0C1.value;
        uniforms.uGrey0C3.value = colors[3] ?? uniforms.uGrey0C2.value;
        uniforms.uGrey0Phase.value = this.backgroundFrame.phase;
        uniforms.uGrey0Cycles.value = this.backgroundFrame.cycles;
        uniforms.uGrey0Scale.value = this.backgroundFrame.scale;
        uniforms.uGrey0Angle.value = this.backgroundFrame.angleRadians;
        uniforms.uGrey0Amt.value = this.backgroundFrame.amount;
        uniforms.uGrey0BgTex.value = this.backgroundImage;
        uniforms.uGrey0BgTexOn.value = this.backgroundImage ? 1 : 0;
        this.renderer.render(this.backgroundScene, this.blitCamera);
      }
    }
    this.passOrder.push('background');

    this.renderer.render(opaqueScene, camera);
    this.passOrder.push('opaque-depth');

    let hasTransmissive = false;
    for (const child of transmissiveScene.children) {
      if (!child.visible) continue;
      child.traverse((object) => {
        if (object instanceof Mesh && object.visible) hasTransmissive = true;
      });
      if (hasTransmissive) break;
    }

    let sceneOutputTexture = this.opaqueTarget.texture;
    if (hasTransmissive || frame?.flare) {
      this.blitTo(this.refractionTarget, this.opaqueTarget.texture);
      this.renderer.setRenderTarget(this.compositeTarget);
      this.renderer.setClearColor(this.backgroundColor, this.backgroundAlpha);
      this.renderer.clear(true, true, true);
      this.blitToCurrentTarget(this.opaqueTarget.texture);
      if (hasTransmissive) {
        for (const child of transmissiveScene.children) {
          child.traverse((object) => {
            if (!(object instanceof Mesh)) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            for (const material of materials) {
              const uniforms = (material as ShaderMaterial).uniforms;
              if (!uniforms) continue;
              if (uniforms.uGrey0RefractionMap) uniforms.uGrey0RefractionMap.value = this.refractionTarget.texture;
              if (uniforms.uGrey0DepthTexture) uniforms.uGrey0DepthTexture.value = this.opaqueTarget.depthTexture;
              if (uniforms.uGrey0Resolution) uniforms.uGrey0Resolution.value.set(this.width, this.height);
              if (uniforms.uGrey0TimeSec) uniforms.uGrey0TimeSec.value = timeSec;
              if (uniforms.uGrey0DepthTexture) this.depthTextureSamples += 1;
            }
          });
        }
        this.renderer.render(transmissiveScene, camera);
      }
      if (frame?.flare) {
        updateGrey0OpticalFlareMaterial(this.flareMaterial, frame, resolveTexture);
        this.renderer.setRenderTarget(this.compositeTarget);
        this.renderer.render(this.flareScene, this.blitCamera);
      }
      sceneOutputTexture = this.compositeTarget.texture;
      this.passOrder.push('refraction-transmission');
    }

    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(this.backgroundColor, this.backgroundAlpha);
    this.renderer.clear(true, true, true);
    const fx = frame?.postFx as Record<string, any> | undefined;
    const hasOpticalPost = Boolean(
      fx && (
        fx.edgeGlassEnabled ||
        fx.lensEnabled ||
        Number(fx.grain ?? 0) > 0 ||
        Number(fx.vignette ?? 0) > 0 ||
        Number(fx.bloom ?? 0) > 0 ||
        Number(fx.chroma ?? 0) > 0 ||
        Number(fx.edgeBlur ?? 0) > 0 ||
        Math.abs(Number(fx.contrast ?? 1) - 1) > 1e-3 ||
        Math.abs(Number(fx.saturation ?? 1) - 1) > 1e-3 ||
        Math.abs(Number(fx.exposure ?? 1) - 1) > 1e-3
      ),
    );
    if (frame?.postPasses?.length) {
      let source = sceneOutputTexture;
      let target = this.postTargetA;
      if (hasOpticalPost && frame) {
        this.postMaterial.uniforms.uGrey0Scene.value = source;
        this.postMaterial.uniforms.uGrey0Label.value = source;
        updateGrey0OpticalPostMaterial(this.postMaterial, frame);
        this.renderer.setRenderTarget(target);
        this.renderer.clear(true, true, true);
        this.postQuad.material = this.postMaterial;
        this.renderer.render(this.postScene, this.blitCamera);
        source = target.texture;
        target = this.postTargetB;
        this.passOrder.push('optical-post');
      }
      for (const pass of sortGrey0PostPasses(frame.postPasses)) {
        const effect = findGrey0Effect(pass.id);
        const depthPass = pass.id === 'grey0-depth-of-field' || pass.id === 'grey0-tilt-shift-depth';
        const colorPass = pass.id === 'grey0-color-grade';
        if (!effect && !depthPass && !colorPass) { frame.diagnostics.push(`Unsupported Grey0 post pass: ${pass.id}`); continue; }
        if (pass.maskAssetId && !this.masks.has(pass.maskAssetId)) { frame.diagnostics.push(`Missing Grey0 mask: ${pass.maskAssetId}`); continue; }
        const key = `${pass.id}|${pass.maskAssetId ? 'masked' : 'plain'}`;
        let material = this.effectMaterials.get(key);
        if (!material) {
          material = depthPass
            ? createGrey0DepthOfFieldMaterial(this.opaqueTarget.depthTexture, this.width, this.height)
            : colorPass ? createGrey0ColorMaterial(this.width, this.height) : createGrey0EffectMaterial(effect!, pass, this.width, this.height, timeSec);
          this.effectMaterials.set(key, material);
          this.ownedMaterials.add(material);
          material.addEventListener('dispose', () => this.ownedMaterials.delete(material!));
        }
        material.uniforms.uGrey0InputTexture.value = source;
        material.uniforms.uGrey0Resolution.value.set(this.width, this.height);
        if (depthPass) {
          const parameters = pass.parameters ?? {};
          const focusMode = String(parameters.focusMode ?? 'auto');
          let focusDist = Number(parameters.focusDistance ?? 0);
          if (!focusDist || focusMode !== 'auto') {
            const cam = frame.camera.position;
            const tgt = frame.camera.target;
            const centerDist = Math.hypot(cam[0] - tgt[0], cam[1] - tgt[1], cam[2] - tgt[2]);
            let minDist = centerDist;
            let maxDist = centerDist;
            if (frame.nodes.length > 0) {
              minDist = Infinity;
              maxDist = 0;
              for (const n of frame.nodes) {
                const p = n.transform.position;
                const d = Math.hypot(cam[0] - p[0], cam[1] - p[1], cam[2] - p[2]);
                if (d < minDist) minDist = d;
                if (d > maxDist) maxDist = d;
              }
            }
            if (focusMode === 'front') focusDist = minDist;
            else if (focusMode === 'back') focusDist = maxDist;
            else if (focusMode === 'axis') focusDist = (minDist + maxDist) * 0.5;
            else focusDist = focusDist || centerDist;
          }
          const focusOffset = Number(parameters.focusOffset ?? 0);
          material.uniforms.uGrey0Near.value = (camera as Camera & { near?: number }).near ?? 0.1;
          material.uniforms.uGrey0Far.value = (camera as Camera & { far?: number }).far ?? 100;
          material.uniforms.uGrey0FocusDistance.value = Math.max(0.05, focusDist + focusOffset);
          material.uniforms.uGrey0Strength.value = Number(parameters.strength ?? 0.6);
          material.uniforms.uGrey0TiltShift.value = pass.id === 'grey0-tilt-shift-depth' ? 1 : 0;
          material.uniforms.uGrey0TiltCenter.value = Number(parameters.tiltCenter ?? 0.5);
          material.uniforms.uGrey0TiltBand.value = Number(parameters.tiltBand ?? 0.18);
          if (material.uniforms.uGrey0BokehMode) {
            material.uniforms.uGrey0BokehMode.value = parameters.bokehMode === 'classic' ? 1 : 0;
          }
          material.uniforms.uGrey0HasMask.value = pass.maskAssetId ? 1 : 0;
        } else if (colorPass) {
          const color = applyGrey0ColorSettings((pass.parameters ?? {}) as import('./colorPass').Grey0ColorSettings);
          material.uniforms.uGrey0Exposure.value = color.exposure;
          material.uniforms.uGrey0Contrast.value = color.contrast;
          material.uniforms.uGrey0Temperature.value = color.temperature;
          material.uniforms.uGrey0Saturation.value = color.saturation;
          material.uniforms.uGrey0ToneMode.value = color.toneMapping === 'none' ? 0 : color.toneMapping === 'reinhard' ? 1 : 2;
          material.uniforms.uGrey0HasMask.value = pass.maskAssetId ? 1 : 0;
        } else {
          const values = Object.fromEntries(effect!.controls.map((control) => [control.key, control.default]));
          Object.assign(values, pass.parameters ?? {});
          const mapped = effect!.shader.uniforms(values, { width: this.width, height: this.height, time: timeSec });
          material.uniforms.uGrey0TimeSec.value = timeSec;
          for (const [name, value] of Object.entries(mapped)) if (material.uniforms[name.replace(/^u/, 'uGrey0')]) material.uniforms[name.replace(/^u/, 'uGrey0')].value = value;
        }
        if (pass.maskAssetId && material.uniforms.uGrey0Mask) material.uniforms.uGrey0Mask.value = this.masks.get(pass.maskAssetId);
        this.renderer.setRenderTarget(target);
        this.renderer.clear(true, true, true);
        this.postQuad.material = material;
        this.renderer.render(this.postScene, this.blitCamera);
        source = target.texture;
        target = target === this.postTargetA ? this.postTargetB : this.postTargetA;
        this.passOrder.push(effect ? grey0EffectId(effect.meta.id) : pass.id);
      }
      this.renderer.setRenderTarget(null);
      this.blitToCurrentTarget(source);
    } else if (frame) {
      this.postMaterial.uniforms.uGrey0Scene.value = sceneOutputTexture;
      this.postMaterial.uniforms.uGrey0Label.value = sceneOutputTexture;
      updateGrey0OpticalPostMaterial(this.postMaterial, frame);
      this.postQuad.material = this.postMaterial;
      this.renderer.render(this.postScene, this.blitCamera);
    } else {
      this.blitToCurrentTarget(sceneOutputTexture);
    }
    this.passOrder.push('screen-output');
    this.checkRenderTargets();
  }

  getResourceCounts(): { geometries: number; textures: number; materials: number } {
    return {
      geometries: this.ownedGeometries.size,
      textures: this.renderTargets.size,
      materials: this.ownedMaterials.size,
    };
  }

  registerMask(id: string, texture: import('three').Texture): void {
    this.assertActive();
    this.masks.set(id, texture);
  }

  setBackgroundImage(texture: import('three').Texture | null): void {
    this.assertActive();
    this.backgroundImage = texture;
  }

  getDiagnostics(): Grey0ComposerDiagnostics {
    const gl = this.renderer.getContext();
    return {
      framebufferStatus: this.framebufferStatus,
      renderTargetStatuses: { ...this.renderTargetStatuses },
      colorFormat: this.opaqueTarget.texture.format,
      colorType: this.opaqueTarget.texture.type,
      depthTextureFormat: this.opaqueTarget.depthTexture?.format ?? 0,
      depthTextureType: this.opaqueTarget.depthTexture?.type ?? 0,
      depthTextureAttached: this.opaqueTarget.depthTexture !== null,
      depthTextureSamples: this.depthTextureSamples,
      refractionMipmaps: this.refractionTarget.texture.generateMipmaps,
      passOrder: [...this.passOrder],
      glError: gl.getError(),
    };
  }

  readCanvasPixel(x: number, y: number): [number, number, number, number] {
    this.assertActive();
    const gl = this.renderer.getContext();
    const pixel = new Uint8Array(4);
    const canvas = this.renderer.domElement;
    const pixelX = Math.min(canvas.width - 1, Math.max(0, Math.floor(x)));
    const pixelY = Math.min(canvas.height - 1, Math.max(0, Math.floor(y)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(pixelX, canvas.height - pixelY - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return [pixel[0], pixel[1], pixel[2], pixel[3]];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const target of [...this.renderTargets]) target.dispose();
    this.renderTargets.clear();
    for (const material of [...this.ownedMaterials]) material.dispose();
    for (const geometry of [...this.ownedGeometries]) geometry.dispose();
    this.blitScene.clear();
    this.backgroundScene.clear();
    this.postScene.clear();
    this.flareScene.clear();
    this.ownedMaterials.clear();
    this.ownedGeometries.clear();
    this.effectMaterials.clear();
    this.masks.clear();
  }

  private createRenderTarget(colorType: TextureDataType, withDepth: boolean, withMipmaps: boolean): WebGLRenderTarget {
    const target = new WebGLRenderTarget(1, 1, {
      format: RGBAFormat,
      type: colorType,
      minFilter: withMipmaps ? LinearMipmapLinearFilter : LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: withDepth,
      stencilBuffer: false,
      generateMipmaps: withMipmaps,
    });
    if (withDepth) {
      const depthTexture = new DepthTexture(1, 1, UnsignedIntType);
      depthTexture.format = DepthFormat;
      depthTexture.minFilter = NearestFilter;
      depthTexture.magFilter = NearestFilter;
      target.depthTexture = depthTexture;
    }
    this.renderTargets.add(target);
    target.addEventListener('dispose', () => this.renderTargets.delete(target));
    return target;
  }

  private probeColorType(): TextureDataType {
    const gl = this.renderer.getContext();
    const supportsFloatTarget = Boolean(gl.getExtension('EXT_color_buffer_float'));
    const requestedType = supportsFloatTarget ? HalfFloatType : UnsignedByteType;
    const probe = new WebGLRenderTarget(1, 1, {
      format: RGBAFormat,
      type: requestedType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    try {
      this.renderer.setRenderTarget(probe);
      const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      this.renderer.setRenderTarget(null);
      probe.dispose();
      return complete ? requestedType : UnsignedByteType;
    } catch {
      this.renderer.setRenderTarget(null);
      probe.dispose();
      return UnsignedByteType;
    }
  }

  private checkFramebuffer(target: WebGLRenderTarget): 'complete' | 'incomplete' {
    const gl = this.renderer.getContext();
    const previousTarget = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(target);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    this.renderer.setRenderTarget(previousTarget);
    return complete ? 'complete' : 'incomplete';
  }

  private checkRenderTargets(): void {
    this.renderTargetStatuses = {
      opaque: this.checkFramebuffer(this.opaqueTarget),
      refraction: this.checkFramebuffer(this.refractionTarget),
      composite: this.checkFramebuffer(this.compositeTarget),
    };
    this.framebufferStatus = Object.values(this.renderTargetStatuses).every((status) => status === 'complete')
      ? 'complete'
      : 'incomplete';
  }

  private blitTo(target: WebGLRenderTarget, texture: WebGLRenderTarget['texture']): void {
    this.renderer.setRenderTarget(target);
    this.renderer.clear(true, true, true);
    this.blitToCurrentTarget(texture);
  }

  private blitToCurrentTarget(texture: WebGLRenderTarget['texture']): void {
    this.blitMaterial.uniforms.uGrey0InputTexture.value = texture;
    this.blitQuad.material = this.blitMaterial;
    this.renderer.render(this.blitScene, this.blitCamera);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('Grey0Composer has been disposed.');
  }
}
