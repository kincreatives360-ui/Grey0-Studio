import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getTemplate, layerCountFor } from '@/templates';
import { useSceneStore } from '@/store/useSceneStore';
import { getEffect, effectDefaults } from '@/effects';
import { applyThreeUniforms, createThreeMaterialCache, disposeThreeMaterials, dropThreeMaterials, threeMaterialsFor } from '@/effects/adapters/three';
import { resolveEasing } from '@/lib/easing';
import { assetIndexForSlot, clamp, hash2, lerp } from '@/lib/motion';
import { loadImage } from '@/lib/textureLoad';
import { cardAspectFor, coverCrop, cropKey, type CropFocus } from '@/lib/crop';
import { advanceVideoForExport, createCardVideo, isVideoSource, prepareVideoForSequentialExport } from '@/lib/videoTexture';
import type { IRenderer, CardSlotBounds } from '@/lib/rendererTypes';
import type { CameraPose, LayerTransform3D } from '@/lib/types';
import { DEFAULT_KINETIC_SETTINGS, resolveTrackTime, resolveTrackKeyframeState, trackAssetIndices, type MotionTrack } from '@/lib/tracks';
import { applyEntrance3D, applyExit3D, buildTransformLifecycle } from '@/lib/transitions';
import type { SceneState } from '@/store/useSceneStore';
import { advancedRasterSize, gradientRasterMaxEdge, gradientSignature, normalizeGradientSpec, paintGradientCanvas } from '@/lib/gradient';
import { parseHexColor, layoutKineticUnits } from '@/lib/textLayout';
import { applyKineticModifiers, sampleTextCharacter } from '@/lib/textCharacterAnimations';
import { getRibbonGeometry } from '@/lib/ribbonGeometry';
import { DynamicSceneEnvironment } from '@/lib/renderer3d/environmentAndParticles';
import { UNWOVEN_VERTEX_SHADER, UNWOVEN_FRAGMENT_SHADER } from '@/lib/unwovenShader';
import { disposeCenterpieceTrack, syncCenterpieceTrack } from '@/lib/renderer3d/centerpiece';
import { resolveCardOverrides } from '@/lib/cardOverrides';
import { CLOTH_VERTEX_SHADER, CLOTH_FRAGMENT_SHADER, getClothPlaneGeometry } from '@/lib/clothShader';
import {
  CrumpleSampler,
  PaperShadowPass,
  createPaperMaterial,
  crumpleKeyIntensity,
  crumpleRoughness,
  paperBackMaterialCode,
  requestPaperBake,
  unsubscribePaperBake,
} from '@/lib/paper';
import {
  createCardShaderMaterial,
  getCardMaterialDef,
  getSubdividedCardGeometry,
  isCardMaterialId,
  updateCardShaderUniforms,
  updateLiquidGlassUniforms,
} from '@/lib/materials';
import { applySecondaryDynamics3D, morphEase, morphPose3D, resolveMorphWindow } from '@/lib/morph';
import { SPRITE_BASE, type Slot3D, type TrackRT3D, getLivePreviewScale } from '@/lib/renderer3d/helpers';
import {
  makeBentPlaneGeometry,
  makeCornerAlphaMap,
  makeCornerPeelGeometry,
  makeCurlPlaneGeometry,
  makePlaceholderTexture,
  makeStickerRollGeometry,
} from '@/three3d/cardMesh';

export type { Slot3D };



// Hybrid 2D/3D renderer. Every timeline track owns an isolated scene, camera,
// depth buffer and RGBA render target; a full-screen compositor then applies
// timeline order, opacity, fades and blend modes before the HUD/export pass.
export class SceneRenderer3D implements IRenderer {
  private fxMaterials = createThreeMaterialCache();
  onDirty?: () => void;   // preview loop hooks this to redraw once after async loads
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 1, 40000);
  private trackRTs = new Map<string, TrackRT3D>();
  private textureCache = new Map<string, THREE.Texture>();
  private texturePromises = new Map<string, Promise<THREE.Texture | null>>();
  private croppedCache = new Map<string, THREE.Texture>(); // cover-crop clones (repeat/offset) of cached bases
  private videoEls = new Map<string, HTMLVideoElement>();   // live <video> per url, for playback + cleanup
  private videoAccessOrder: string[] = []; // LRU tracking for video elements
  private readonly MAX_VIDEO_ELEMENTS = 12; // cap to avoid GPU memory pressure
  private exportVideoFrames = new Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture }>();
  private placeholders = new Map<number, THREE.CanvasTexture>();
  private cornerMaps = new Map<string, THREE.CanvasTexture>();
  private raycaster = new THREE.Raycaster();
  private gradientTex: THREE.CanvasTexture | null = null;
  private gradientCanvas: HTMLCanvasElement | null = null;
  private gradientSig = '';
  private backgroundTex: THREE.CanvasTexture | null = null;
  private backgroundSig = '';
  private backgroundGeneration = 0;
  // HUD overlay (logo + safe-area) rendered orthographically on top.
  private hud = new THREE.Scene();
  private hudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private logoMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private logoUrl = '';
  private safeLine: THREE.LineLoop | null = null;
  private selectionLine: THREE.LineLoop | null = null;
  private selectionHandles: THREE.Points | null = null;
  private composeA!: THREE.WebGLRenderTarget;
  private composeB!: THREE.WebGLRenderTarget;
  private dofTarget!: THREE.WebGLRenderTarget;
  private dofMaterial: THREE.ShaderMaterial | null = null;
  private paperSamplers = new Map<string, CrumpleSampler>();
  private paperShadowPass?: PaperShadowPass;
  private onPaperBakeReady = () => { this.onDirty?.(); };
  private tmpMatTint = new THREE.Color();
  
  private composeScene = new THREE.Scene();
  private composeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  private composeQuad!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private outputScene = new THREE.Scene();
  private fxScene = new THREE.Scene();
  private outputQuad!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private fxQuad!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private cardPlaneGeometry = new THREE.PlaneGeometry(1, 1);
  private cardBodyGeometry = new RoundedBoxGeometry(1, 1, 1, 3, 0.055);
  private bentCardGeometries = new Map<string, THREE.BufferGeometry>();
  private readonly MAX_BENT_GEOMETRIES = 256;
  private resolution = 1;
  private isExporting = false;

  public setExporting(exporting: boolean) {
    this.isExporting = exporting;
  }
  private r3f: import('@/lib/r3fSceneBridge').R3FSceneBridge | null = null;
  private width = 810;
  private height = 1080;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envMapCache = new Map<string, THREE.WebGLRenderTarget>();
  private dynamicEnv = new DynamicSceneEnvironment();
  private contextCanvas: HTMLCanvasElement | null = null;
  private onContextLost: ((e: Event) => void) | null = null;
  private onContextRestored: (() => void) | null = null;
  private tmpBgColor = new THREE.Color();
  ready = false;
  private destroyed = false;

  async init(canvas: HTMLCanvasElement) {
    if (this.destroyed) return;
    const s = useSceneStore.getState();
    this.width = s.width;
    this.height = s.height;
    const baseOpts: THREE.WebGLRendererParameters = {
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true, // required for toDataURL export capture
    };
    try {
      this.renderer = new THREE.WebGLRenderer({
        ...baseOpts,
        powerPreference: 'high-performance', // hint the browser to use the discrete GPU
      });
    } catch {
      try {
        this.renderer = new THREE.WebGLRenderer({ ...baseOpts, powerPreference: 'default' });
      } catch {
        this.renderer = new THREE.WebGLRenderer({ ...baseOpts, antialias: false });
      }
    }
    this.contextCanvas = canvas;
    this.onContextLost = (e: Event) => {
      e.preventDefault();
      this.ready = false;
    };
    this.onContextRestored = () => {
      if (this.destroyed) return;
      this.rebuildContextResources();
    };
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.resolution = getLivePreviewScale();
    this.renderer.setPixelRatio(this.resolution);
    this.renderer.setSize(this.width, this.height, false);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const { R3FSceneBridge } = await import('@/lib/r3fSceneBridge');
    if (this.destroyed) return;
    this.r3f = new R3FSceneBridge();
    await this.r3f.init(canvas, this.renderer, this.scene, this.camera, this.width, this.height);
    if (this.destroyed) return;
    this.createCompositor();
    this.ready = true;
    this.syncAssets();
  }

  /**
   * Recreate GPU-bound resources after a browser WebGL context loss/restore
   * (common on mobile Safari under memory pressure or tab backgrounding).
   */
  private rebuildContextResources() {
    try {
      this.pmrem?.dispose();
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      this.pmrem.compileEquirectangularShader();

      this.envMapCache.forEach((t) => t.dispose());
      this.envMapCache.clear();

      this.composeA?.dispose();
      this.composeB?.dispose();
      this.dofTarget?.dispose();
    this.paperShadowPass?.dispose();
    this.paperSamplers.clear();
    unsubscribePaperBake(this.onPaperBakeReady);
      this.dofMaterial?.dispose();
      this.dofMaterial = null;
      this.composeQuad?.geometry.dispose();
      this.composeQuad?.material.dispose();
      this.fxQuad?.geometry.dispose();
      disposeThreeMaterials(this.fxMaterials);
      this.outputQuad?.geometry.dispose();
      this.outputQuad?.material.dispose();
      this.composeScene.clear();
      this.fxScene.clear();
      this.outputScene.clear();
      this.createCompositor();

      this.trackRTs.forEach((rt) => {
        const hadDepthTex = Boolean(rt.target.depthTexture);
        rt.target.dispose();
        rt.target = this.makeTarget(true, hadDepthTex);
        rt.currentLighting = undefined;
      });

      this.textureCache.forEach((t) => { t.needsUpdate = true; });
      this.croppedCache.forEach((t) => { t.needsUpdate = true; });
      this.placeholders.forEach((t) => { t.needsUpdate = true; });
      this.cornerMaps.forEach((t) => { t.needsUpdate = true; });
      if (this.gradientTex) this.gradientTex.needsUpdate = true;
      if (this.backgroundTex) this.backgroundTex.needsUpdate = true;

      this.ready = true;
      this.invalidateTracks();
      this.syncAssets(true);
      this.onDirty?.();
    } catch (err) {
      console.error('Failed to rebuild WebGL resources after context restore:', err);
      this.ready = false;
    }
  }

  resize(width: number, height: number, resolution?: number) {
    if (!this.ready) return;
    this.width = width;
    this.height = height;
    this.resolution = resolution ?? getLivePreviewScale();
    this.renderer.setPixelRatio(this.resolution);
    this.renderer.setSize(width, height, false);
    // R3F is only the Box scene-graph reconciler. It must never own the CSS
    // size of this canvas, otherwise a later Aspect change updates pixels but
    // leaves the visible frame pinned to the initial dimensions.
    this.renderer.domElement.style.removeProperty('width');
    this.renderer.domElement.style.removeProperty('height');
    const rw = Math.max(1, Math.round(width * this.resolution));
    const rh = Math.max(1, Math.round(height * this.resolution));
    this.composeA?.setSize(rw, rh);
    this.composeB?.setSize(rw, rh);
    this.dofTarget?.setSize(rw, rh);
    this.dofMaterial?.uniforms.uResolution.value.set(rw, rh);
    this.trackRTs.forEach((rt) => rt.target.setSize(rw, rh));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setCaptureScale(k: number) {
    const { width, height } = useSceneStore.getState();
    this.resize(width, height, k === 1 ? getLivePreviewScale() : k);
  }

  // Map the house `perspective` control (0–200) onto the camera: low values =
  // long lens (near-ortho), high = wide-angle. Camera distance keeps the z=0
  // plane at exact preview-pixel scale for any fov. Supports custom camera controls
  // (pan, tilt, roll, dolly, view presets, auto-tracking, shake).
  private updateTrackCamera(
    camera: THREE.PerspectiveCamera | THREE.OrthographicCamera,
    perspective: number,
    pose?: CameraPose,
    trackValues?: Record<string, any>,
    localFrame: number = 0,
    localTotal: number = 1,
    slots?: Slot3D[],
    s?: SceneState
  ) {
    if (camera instanceof THREE.OrthographicCamera) {
      camera.left = -this.width / 2;
      camera.right = this.width / 2;
      camera.top = this.height / 2;
      camera.bottom = -this.height / 2;
      camera.near = -20000;
      camera.far = 20000;
      camera.position.set(0, 0, 1000);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      return;
    }

    const isControlTruthy = (val: any) => val === true || val === 'on' || val === 'yes';
    const customEnabled = isControlTruthy(trackValues?.cameraCustom);
    const refFov = pose?.fov ?? lerp(15, 95, clamp(perspective, 0, 200) / 200);
    let fov = refFov;

    const customFov = trackValues?.camFov ?? trackValues?.cameraFov ?? trackValues?.fov;
    if (customEnabled && typeof customFov === 'number' && Number.isFinite(customFov)) {
      fov = clamp(Number(customFov), 10, 140);
    }

    camera.fov = fov;
    camera.aspect = this.width / this.height;
    const D = (this.height / 2) / Math.tan((refFov * Math.PI) / 360);

    let position = pose?.position
      ? { x: pose.position.x, y: pose.position.y, z: pose.position.z }
      : { x: 0, y: 0, z: D * (pose?.distance ?? 1) };
    let target = pose?.target
      ? { x: pose.target.x, y: pose.target.y, z: pose.target.z }
      : { x: 0, y: 0, z: 0 };

    const viewPreset = trackValues?.viewPreset ?? 'custom';
    if (customEnabled && viewPreset !== 'custom') {
      switch (viewPreset) {
        case 'hero':
          position = { x: 0, y: D * 0.18, z: D * 0.85 };
          target = { x: 0, y: 0, z: 0 };
          break;
        case 'topdown':
          position = { x: 0, y: -D * 1.25, z: D * 0.15 };
          target = { x: 0, y: 0, z: 0 };
          break;
        case 'lowangle':
          position = { x: 0, y: D * 0.85, z: D * 0.85 };
          target = { x: 0, y: 0, z: 0 };
          break;
        case 'isometric':
          position = { x: D * 0.75, y: -D * 0.75, z: D * 0.85 };
          target = { x: 0, y: 0, z: 0 };
          break;
        case 'side':
          position = { x: D * 1.15, y: 0, z: D * 0.2 };
          target = { x: 0, y: 0, z: 0 };
          break;
      }
    }

    const isTopDown = customEnabled && viewPreset === 'topdown';
    camera.up.set(0, isTopDown ? 0 : 1, isTopDown ? -1 : 0);

    const trackCard = customEnabled && isControlTruthy(trackValues?.trackCard);
    if (trackCard && slots && slots.length > 0) {
      const activeIndex = Math.floor((localFrame / Math.max(1, localTotal)) * slots.length) % slots.length;
      const activeSlot = slots[activeIndex];
      if (activeSlot?.root) {
        const wp = new THREE.Vector3();
        activeSlot.root.getWorldPosition(wp);
        target = { x: wp.x, y: -wp.y, z: wp.z };
      }
    }

    const p3 = new THREE.Vector3(position.x, -position.y, position.z);
    const t3 = new THREE.Vector3(target.x, -target.y, target.z);

    if (customEnabled) {
      // Spherical camera zoom, orbit, elevation, and drift around target
      const camZoom = Number(trackValues?.cameraZoom ?? 1);
      const camOrbitDeg = Number(trackValues?.cameraOrbit ?? 0);
      const camElevDeg = Number(trackValues?.cameraElevation ?? 0);
      const camDrift = Number(trackValues?.cameraDrift ?? 0);
      const cyclePhase = (localFrame / Math.max(1, localTotal)) * Math.PI * 2;
      const orbitRad = (camOrbitDeg * Math.PI) / 180 + Math.sin(cyclePhase) * camDrift;
      const elevRad = (camElevDeg * Math.PI) / 180 + Math.cos(cyclePhase) * camDrift * 0.4;

      if (camZoom !== 1 || orbitRad !== 0 || elevRad !== 0) {
        const rel = new THREE.Vector3().subVectors(p3, t3);
        if (camZoom > 0.01 && camZoom !== 1) {
          rel.multiplyScalar(camZoom);
        }
        if (elevRad !== 0) {
          const ce = Math.cos(elevRad), se = Math.sin(elevRad);
          const ny = rel.y * ce + rel.z * se;
          const nz = -rel.y * se + rel.z * ce;
          rel.y = ny;
          rel.z = nz;
        }
        if (orbitRad !== 0) {
          const co = Math.cos(orbitRad), so = Math.sin(orbitRad);
          const nx = rel.x * co + rel.z * so;
          const nz = -rel.x * so + rel.z * co;
          rel.x = nx;
          rel.z = nz;
        }
        p3.copy(t3).add(rel);
      }

      const dollyX = Number(trackValues?.dollyX ?? 0);
      const dollyY = Number(trackValues?.dollyY ?? 0);
      const dollyZ = Number(trackValues?.dollyZ ?? 0);

      // Compute camera view basis vectors
      const fwd = new THREE.Vector3().subVectors(t3, p3).normalize();
      if (fwd.lengthSq() < 0.0001) fwd.set(0, 0, -1);
      const upVec = isTopDown ? new THREE.Vector3(0, 0, -1) : (Math.abs(fwd.y) > 0.96 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0));
      const right = new THREE.Vector3().crossVectors(fwd, upVec).normalize();
      const trueUp = new THREE.Vector3().crossVectors(right, fwd).normalize();

      // Dolly X = Truck left/right, Dolly Y = Pedestal up/down, Dolly Z = Push in towards target
      p3.addScaledVector(right, dollyX)
        .addScaledVector(trueUp, dollyY)
        .addScaledVector(fwd, dollyZ);

      // Keep look direction parallel unless tracking a specific card
      if (!trackCard) {
        t3.addScaledVector(right, dollyX).addScaledVector(trueUp, dollyY);
      }

      // Camera shake: seamless harmonic oscillation relative to camera view
      const rawShake = Number(trackValues?.cameraShake ?? 0);
      if (rawShake > 0) {
        const intensity = (rawShake / 100) * 30;
        const shakeFreq = Math.max(1, Math.round(Number(trackValues?.shakeSpeed ?? 1)));
        const cycle = (localFrame / Math.max(1, localTotal)) * Math.PI * 2;
        const sx = (Math.sin(cycle * (shakeFreq * 2)) + Math.sin(cycle * (shakeFreq * 5) + 0.7) * 0.4) * (intensity * 0.4);
        const sy = (Math.sin(cycle * (shakeFreq * 3) + 1.3) + Math.sin(cycle * (shakeFreq * 7) + 2.1) * 0.35) * (intensity * 0.4);
        const sz = Math.sin(cycle * (shakeFreq * 4) + 0.5) * (intensity * 0.3);

        p3.addScaledVector(right, sx).addScaledVector(trueUp, sy).addScaledVector(fwd, sz);
      }
    }

    camera.position.copy(p3);
    camera.lookAt(t3);

    if (customEnabled) {
      const panDeg = Number(trackValues?.cameraPan ?? trackValues?.camPan ?? trackValues?.pan ?? 0);
      const tiltDeg = Number(trackValues?.cameraTilt ?? trackValues?.camTilt ?? trackValues?.tilt ?? 0);
      const rollDeg = Number(trackValues?.cameraRoll ?? trackValues?.camRoll ?? trackValues?.roll ?? 0);

      if (panDeg !== 0 || tiltDeg !== 0 || rollDeg !== 0) {
        const panRad = (panDeg * Math.PI) / 180;
        const tiltRad = (tiltDeg * Math.PI) / 180;
        const rollRad = (rollDeg * Math.PI) / 180;

        const euler = new THREE.Euler(tiltRad, -panRad, -rollRad, 'YXZ');
        camera.quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
      }
    }

    camera.near = Math.max(1, pose?.near ?? 2);
    camera.far = pose?.far ?? Math.max(D * 12, Math.abs(p3.z) * 12 + 10000);
    camera.updateProjectionMatrix();
  }

  private makeTarget(depthBuffer: boolean, withDepthTexture = false) {
    const target = new THREE.WebGLRenderTarget(
      Math.max(1, Math.round(this.width * this.resolution)),
      Math.max(1, Math.round(this.height * this.resolution)),
      { depthBuffer, stencilBuffer: false },
    );
    target.texture.minFilter = THREE.LinearFilter;
    target.texture.magFilter = THREE.LinearFilter;
    target.texture.generateMipmaps = false;
    if (withDepthTexture) {
      target.depthTexture = new THREE.DepthTexture(
        Math.max(1, Math.round(this.width * this.resolution)),
        Math.max(1, Math.round(this.height * this.resolution)),
        THREE.UnsignedIntType,
      );
      target.samples = 0;
    } else {
      target.samples = Math.max(1, Math.min(8, this.renderer.capabilities.maxSamples));
    }
    return target;
  }

  private getDofMaterial(): THREE.ShaderMaterial {
    if (this.dofMaterial) return this.dofMaterial;
    this.dofMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uFocusDist: { value: 1100 },
        uAperture: { value: 35 },
        uBlurAmount: { value: 45 },
        uNear: { value: 0.1 },
        uFar: { value: 40000 },
        uResolution: { value: new THREE.Vector2(this.width * this.resolution, this.height * this.resolution) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform float uFocusDist;
        uniform float uAperture;
        uniform float uBlurAmount;
        uniform float uNear;
        uniform float uFar;
        uniform vec2 uResolution;
        varying vec2 vUv;

        // Linearize depth buffer value to camera space distance
        float getLinearDepth(vec2 uv) {
          float z = texture2D(tDepth, uv).r;
          if (z >= 0.999999) return uFar;
          return (uNear * uFar) / (uFar - z * (uFar - uNear));
        }

        void main() {
          vec4 centerCol = texture2D(tColor, vUv);

          if (uBlurAmount <= 0.01) {
            gl_FragColor = centerCol;
            return;
          }

          float maxRadius = (clamp(uBlurAmount / 100.0, 0.0, 1.0)) * 36.0;

          // For empty background pixels, test coarse 4-tap reach to allow soft bokeh dilation
          if (centerCol.a <= 0.001) {
            if (maxRadius < 0.5) {
              gl_FragColor = vec4(0.0);
              return;
            }
            vec2 rStep = (maxRadius * 0.75) / uResolution;
            float tapSum = texture2D(tColor, vUv + vec2(rStep.x, 0.0)).a +
                           texture2D(tColor, vUv - vec2(rStep.x, 0.0)).a +
                           texture2D(tColor, vUv + vec2(0.0, rStep.y)).a +
                           texture2D(tColor, vUv - vec2(0.0, rStep.y)).a;
            if (tapSum <= 0.001) {
              gl_FragColor = vec4(0.0);
              return;
            }
          }

          float depth = getLinearDepth(vUv);

          // Optical Circle of Confusion: how far the point is from the sharp focal plane
          float distFromFocus = abs(depth - uFocusDist);

          // Aperture controls falloff rate: higher aperture = narrower sharp zone, faster blur
          float ap = clamp(uAperture / 100.0, 0.01, 1.0);
          float focalZone = max(30.0, uFocusDist * 0.4) * (1.15 - ap * 0.95);

          float coc = clamp(distFromFocus / focalZone, 0.0, 1.0);
          coc = smoothstep(0.03, 0.95, coc);

          float radius = centerCol.a > 0.001 ? (coc * maxRadius) : maxRadius;

          if (radius < 0.3) {
            gl_FragColor = centerCol;
            return;
          }

          vec4 colorAcc = centerCol;
          float totalWeight = 1.0;

          const int SAMPLES = 28;
          for (int i = 1; i <= SAMPLES; i++) {
            float fi = float(i);
            float angle = fi * 2.39996323; // Golden angle (~137.5 deg)
            float r = sqrt((fi - 0.5) / float(SAMPLES)) * radius;
            vec2 offset = vec2(cos(angle), sin(angle)) * (r / uResolution);
            vec2 sampleUv = clamp(vUv + offset, 0.0, 1.0);

            vec4 sCol = texture2D(tColor, sampleUv);
            if (sCol.a <= 0.001) {
              totalWeight += 1.0;
              continue;
            }

            float sDepth = getLinearDepth(sampleUv);

            // Bleed weighting: sharp foreground edges stay sharp against blurred background
            float weight = 1.0;
            if (sDepth > depth && coc < 0.2) {
              weight = 0.05;
            } else {
              float lum = dot(sCol.rgb, vec3(0.299, 0.587, 0.114));
              weight = 1.0 + pow(lum, 2.0) * 1.5;
            }

            colorAcc += sCol * weight;
            totalWeight += weight;
          }

          gl_FragColor = colorAcc / totalWeight;
        }
      `,
    });
    return this.dofMaterial;
  }

  private createCompositor() {
    this.composeA = this.makeTarget(false);
    this.composeB = this.makeTarget(false);
    this.dofTarget = this.makeTarget(false);
    const geometry = new THREE.PlaneGeometry(2, 2);
    const composeMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        baseMap: { value: null },
        layerMap: { value: null },
        opacity: { value: 1 },
        blendMode: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
      fragmentShader: `
        uniform sampler2D baseMap;
        uniform sampler2D layerMap;
        uniform float opacity;
        uniform int blendMode;
        varying vec2 vUv;

        float blendOverlay(float b, float s) {
          return b < 0.5 ? 2.0 * b * s : 1.0 - 2.0 * (1.0 - b) * (1.0 - s);
        }

        float blendSoftLight(float b, float s) {
          return s < 0.5 ? (2.0 * s - 1.0) * (b - b * b) + b : (2.0 * s - 1.0) * (sqrt(max(0.0, b)) - b) + b;
        }

        float getLum(vec3 c) {
          return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
        }

        vec3 clipColor(vec3 c) {
          float l = getLum(c);
          float n = min(min(c.r, c.g), c.b);
          float x = max(max(c.r, c.g), c.b);
          if (n < 0.0) {
            c = l + (((c - l) * l) / max(0.0001, l - n));
          }
          if (x > 1.0) {
            c = l + (((c - l) * (1.0 - l)) / max(0.0001, x - l));
          }
          return clamp(c, 0.0, 1.0);
        }

        vec3 setLum(vec3 c, float l) {
          float d = l - getLum(c);
          return clipColor(c + d);
        }

        float getSat(vec3 c) {
          return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
        }

        vec3 setSat(vec3 c, float s) {
          float cMin = min(min(c.r, c.g), c.b);
          float cMax = max(max(c.r, c.g), c.b);
          vec3 res = vec3(0.0);
          if (cMax > cMin) {
            res = (c - cMin) * s / (cMax - cMin);
          }
          return res;
        }

        void main(){
          vec4 base = texture2D(baseMap, vUv);
          vec4 layer = texture2D(layerMap, vUv);
          float a = clamp(layer.a * opacity, 0.0, 1.0);
          vec3 straight = layer.a > 0.00001 ? layer.rgb / layer.a : vec3(0.0);
          vec3 blend = straight;

          if (blendMode == 1) {
            blend = min(vec3(1.0), base.rgb + straight);
          } else if (blendMode == 2) {
            blend = vec3(1.0) - (vec3(1.0) - base.rgb) * (vec3(1.0) - straight);
          } else if (blendMode == 3) {
            blend = base.rgb * straight;
          } else if (blendMode == 4) {
            blend = min(base.rgb, straight);
          } else if (blendMode == 5) {
            blend = max(base.rgb, straight);
          } else if (blendMode == 6) {
            blend = vec3(
              straight.r <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - base.r) / straight.r),
              straight.g <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - base.g) / straight.g),
              straight.b <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - base.b) / straight.b)
            );
          } else if (blendMode == 7) {
            blend = max(vec3(0.0), base.rgb + straight - vec3(1.0));
          } else if (blendMode == 8) {
            blend = vec3(
              straight.r >= 1.0 ? 1.0 : min(1.0, base.r / max(0.0001, 1.0 - straight.r)),
              straight.g >= 1.0 ? 1.0 : min(1.0, base.g / max(0.0001, 1.0 - straight.g)),
              straight.b >= 1.0 ? 1.0 : min(1.0, base.b / max(0.0001, 1.0 - straight.b))
            );
          } else if (blendMode == 9) {
            blend = vec3(
              blendOverlay(base.r, straight.r),
              blendOverlay(base.g, straight.g),
              blendOverlay(base.b, straight.b)
            );
          } else if (blendMode == 10) {
            blend = vec3(
              blendSoftLight(base.r, straight.r),
              blendSoftLight(base.g, straight.g),
              blendSoftLight(base.b, straight.b)
            );
          } else if (blendMode == 11) {
            blend = vec3(
              blendOverlay(straight.r, base.r),
              blendOverlay(straight.g, base.g),
              blendOverlay(straight.b, base.b)
            );
          } else if (blendMode == 12) {
            blend = vec3(
              straight.r < 0.5 ? (straight.r <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - base.r) / (2.0 * straight.r))) : (straight.r >= 1.0 ? 1.0 : min(1.0, base.r / max(0.0001, 2.0 * (1.0 - straight.r)))),
              straight.g < 0.5 ? (straight.g <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - base.g) / (2.0 * straight.g))) : (straight.g >= 1.0 ? 1.0 : min(1.0, base.g / max(0.0001, 2.0 * (1.0 - straight.g)))),
              straight.b < 0.5 ? (straight.b <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - base.b) / (2.0 * straight.b))) : (straight.b >= 1.0 ? 1.0 : min(1.0, base.b / max(0.0001, 2.0 * (1.0 - straight.b))))
            );
          } else if (blendMode == 13) {
            blend = clamp(base.rgb + 2.0 * straight - vec3(1.0), 0.0, 1.0);
          } else if (blendMode == 14) {
            blend = vec3(
              straight.r > 0.5 ? max(base.r, 2.0 * (straight.r - 0.5)) : min(base.r, 2.0 * straight.r),
              straight.g > 0.5 ? max(base.g, 2.0 * (straight.g - 0.5)) : min(base.g, 2.0 * straight.g),
              straight.b > 0.5 ? max(base.b, 2.0 * (straight.b - 0.5)) : min(base.b, 2.0 * straight.b)
            );
          } else if (blendMode == 15) {
            blend = step(vec3(1.0), base.rgb + straight);
          } else if (blendMode == 16) {
            blend = abs(base.rgb - straight);
          } else if (blendMode == 17) {
            blend = base.rgb + straight - 2.0 * base.rgb * straight;
          } else if (blendMode == 18) {
            blend = max(vec3(0.0), base.rgb - straight);
          } else if (blendMode == 19) {
            blend = vec3(
              straight.r <= 0.0 ? 1.0 : min(1.0, base.r / straight.r),
              straight.g <= 0.0 ? 1.0 : min(1.0, base.g / straight.g),
              straight.b <= 0.0 ? 1.0 : min(1.0, base.b / straight.b)
            );
          } else if (blendMode == 20) {
            blend = setLum(setSat(base.rgb, getSat(straight)), getLum(base.rgb));
          } else if (blendMode == 21) {
            blend = setLum(straight, getLum(base.rgb));
          } else if (blendMode == 22) {
            blend = setLum(base.rgb, getLum(straight));
          } else if (blendMode == 23) {
            blend = setLum(setSat(straight, getSat(base.rgb)), getLum(base.rgb));
          }

          float outA = clamp(base.a + a * (1.0 - base.a), 0.0, 1.0);
          vec3 outRgb = mix(base.rgb, blend, a);
          gl_FragColor = vec4(outRgb, outA);
        }
      `,
    });
    this.composeQuad = new THREE.Mesh(geometry, composeMaterial);
    this.composeScene.add(this.composeQuad);

    // The output pass is now a plain copy to the canvas. It used to carry the
    // pixelate maths itself — that moved into effects/pixelate.ts, where both
    // engines read it from one place.
    const outputMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      uniforms: { map: { value: null } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
      fragmentShader: `
        uniform sampler2D map;
        varying vec2 vUv;
        void main(){
          gl_FragColor = texture2D(map, vUv);
          #include <colorspace_fragment>
        }
      `,
    });
    this.outputQuad = new THREE.Mesh(geometry.clone(), outputMaterial);
    this.outputScene.add(this.outputQuad);

    // The quad every effect pass renders through. Its material is swapped per
    // effect; the geometry and the scene are built once.
    this.fxQuad = new THREE.Mesh(geometry.clone(), outputMaterial);
    this.fxScene.add(this.fxQuad);
  }

  // Cover-fit via UV window (repeat/offset) on a clone sharing the decoded
  // image — mirrors the Pixi renderer's frame-cropped texture views.
  private croppedView(url: string, base: THREE.Texture, aspect: number, crop?: CropFocus): { tex: THREE.Texture; fw: number; fh: number } {
    const img = base?.image as HTMLImageElement | undefined;
    const iw = img?.width ?? 0;
    const ih = img?.height ?? 0;
    if (!iw || !ih) {
      return { tex: base, fw: 480, fh: 600 };
    }
    const { fx, fy, fw, fh } = coverCrop(iw, ih, aspect, crop);
    const key = cropKey(url, aspect, crop);
    let tex = this.croppedCache.get(key);
    if (!tex) {
      tex = base.clone();
      if (fw > 0 && fh > 0) {
        tex.repeat.set(fw / iw, fh / ih);
        tex.offset.set(fx / iw, 1 - (fy + fh) / ih); // three's V origin is bottom
      }
      tex.needsUpdate = true;
      this.croppedCache.set(key, tex);
    }
    return { tex, fw: fw || iw, fh: fh || ih };
  }

  private isVideoUrlInUse(url: string): boolean {
    const baseTex = this.textureCache.get(url);
    for (const rt of this.trackRTs.values()) {
      for (const slot of rt.slots) {
        const map = slot.front.material.map;
        if (!map) continue;
        if (baseTex && map === baseTex) return true;
        for (const [key, cTex] of this.croppedCache.entries()) {
          if (cTex === map && key.startsWith(url + '|')) return true;
        }
      }
    }
    return false;
  }

  private markVideoAccessed(url: string): void {
    // Move to end (most recently used)
    const idx = this.videoAccessOrder.indexOf(url);
    if (idx >= 0) this.videoAccessOrder.splice(idx, 1);
    this.videoAccessOrder.push(url);
    
    // Evict LRU if over capacity, skipping videos currently bound to active slots
    let attempts = this.videoAccessOrder.length;
    while (this.videoAccessOrder.length > this.MAX_VIDEO_ELEMENTS && attempts-- > 0) {
      const lruUrl = this.videoAccessOrder.shift()!;
      if (this.isVideoUrlInUse(lruUrl)) {
        this.videoAccessOrder.push(lruUrl);
        continue;
      }
      const video = this.videoEls.get(lruUrl);
      if (video) {
        try { video.pause(); video.removeAttribute('src'); video.load(); } catch { /* noop */ }
        this.videoEls.delete(lruUrl);
      }
      const baseTex = this.textureCache.get(lruUrl);
      if (baseTex) {
        baseTex.dispose();
        this.textureCache.delete(lruUrl);
      }
      // Also clean up any cropped cache entries for this URL
      for (const [key, tex] of this.croppedCache.entries()) {
        if (key.startsWith(lruUrl + '|')) {
          tex.dispose();
          this.croppedCache.delete(key);
        }
      }
    }
  }

  private loadTexture(url: string): Promise<THREE.Texture | null> {
    const cached = this.textureCache.get(url);
    if (cached) return Promise.resolve(cached);
    const pending = this.texturePromises.get(url);
    if (pending) return pending;
    const promise = loadImage(url)
      .then((img) => {
        if (!img || !this.ready) return null;
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        // Every card can end up viewed near edge-on — a Card Tunnel wall close to
        // the vanishing point, a Surface curve's far edge, any face turned away
        // in Box or Orbit. Mipmapping alone still aliases badly at a grazing
        // angle because it picks ONE isotropic mip level for a footprint that is
        // actually long and thin; anisotropic filtering samples along that
        // footprint instead, which is what removes the fine horizontal banding
        // those views showed. Applied once here because cropped views (below)
        // are `.clone()`d from this texture and inherit it.
        tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        tex.needsUpdate = true;
        this.textureCache.set(url, tex);
        return tex;
      })
      .finally(() => { this.texturePromises.delete(url); });
    this.texturePromises.set(url, promise);
    return promise;
  }

  private getOrCreateVideo(url: string): HTMLVideoElement {
    let video = this.videoEls.get(url);
    if (!video) {
      video = createCardVideo(url);
      this.videoEls.set(url, video);
      video.play().catch(() => { /* autoplay blocked — first frame only */ });
    }
    this.markVideoAccessed(url);
    return video;
  }

  private lastSyncTracksRef: unknown = null;
  private lastSyncAssetsRef: unknown = null;
  private lastSyncCardShape: unknown = null;
  private lastSyncLighting: unknown = null;
  private lastSyncDims = '';

  syncAssets(force = false) {
    if (!this.ready) return;
    const s = useSceneStore.getState();
    const dimsKey = `${s.width}x${s.height}`;
    if (
      !force &&
      s.tracks === this.lastSyncTracksRef &&
      s.assets === this.lastSyncAssetsRef &&
      s.cardShape === this.lastSyncCardShape &&
      s.studioLighting === this.lastSyncLighting &&
      dimsKey === this.lastSyncDims
    ) {
      return;
    }
    this.lastSyncTracksRef = s.tracks;
    this.lastSyncAssetsRef = s.assets;
    this.lastSyncCardShape = s.cardShape;
    this.lastSyncLighting = s.studioLighting;
    this.lastSyncDims = dimsKey;

    const activeTrackIds = new Set(s.tracks.map((track) => track.id));
    for (const [id, rt] of this.trackRTs) {
      if (!activeTrackIds.has(id)) {
        this.r3f?.remove(id);
        this.destroyTrack(rt);
        this.trackRTs.delete(id);
      }
    }
    s.tracks.forEach((track) => {
      let rt = this.trackRTs.get(track.id);
      if (!rt) {
        const scene = new THREE.Scene();
        const group = new THREE.Group();
        scene.add(group);
        const hemi = new THREE.HemisphereLight(0xffffff, 0x202028, 1.0);
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
        keyLight.position.set(-420, 560, 900);
        keyLight.castShadow = true;
        keyLight.shadow.bias = -0.00025;
        keyLight.shadow.normalBias = 0.025;
        keyLight.shadow.camera.near = 10;
        keyLight.shadow.camera.far = 5000;
        keyLight.shadow.camera.left = -1400;
        keyLight.shadow.camera.right = 1400;
        keyLight.shadow.camera.top = 1400;
        keyLight.shadow.camera.bottom = -1400;
        const fillLight = new THREE.DirectionalLight(0xe8f0fe, 0.45);
        fillLight.position.set(480, -250, -300);
        scene.add(hemi, keyLight, keyLight.target, fillLight, fillLight.target);
        const tpl = track.kind !== 'text' && track.kind !== 'adjustment' && track.templateId ? getTemplate(track.templateId) : null;
      const morphTargetTpl = track.morphTo?.targetTrackId
        ? (() => {
            const tt = s.tracks.find((x) => x.id === track.morphTo!.targetTrackId);
            return tt && tt.kind !== 'text' && tt.kind !== 'adjustment' && tt.templateId ? getTemplate(tt.templateId) : null;
          })()
        : null;
      const is3d = Boolean(
        (tpl && (tpl.meta.engine === 'webgl' || tpl.meta.engine === 'align')) ||
        (morphTargetTpl && (morphTargetTpl.meta.engine === 'webgl' || morphTargetTpl.meta.engine === 'align'))
      );
        const isControlTruthy = (val: any) => val === true || val === 'on' || val === 'yes';
        const needsDepthTex = is3d && isControlTruthy(track.values?.cameraCustom) && isControlTruthy(track.values?.enableDoF);
        rt = {
          scene, group,
          camera: is3d ? new THREE.PerspectiveCamera(50, 1, 1, 40000) : new THREE.OrthographicCamera(),
          target: this.makeTarget(true, needsDepthTex),
          slots: [], countSig: -1, assetSig: '', active: false, opacity: 1, blend: 'normal',
          keyLight, fillLight, hemi,
          r3fManaged: false,
          r3fVersion: 0,
        };
        this.trackRTs.set(track.id, rt);
      }
      const tpl = track.kind !== 'text' && track.kind !== 'adjustment' && track.templateId ? getTemplate(track.templateId) : null;
      const morphTargetTpl = track.morphTo?.targetTrackId
        ? (() => {
            const tt = s.tracks.find((x) => x.id === track.morphTo!.targetTrackId);
            return tt && tt.kind !== 'text' && tt.kind !== 'adjustment' && tt.templateId ? getTemplate(tt.templateId) : null;
          })()
        : null;
      const is3d = Boolean(
        (tpl && (tpl.meta.engine === 'webgl' || tpl.meta.engine === 'align')) ||
        (morphTargetTpl && (morphTargetTpl.meta.engine === 'webgl' || morphTargetTpl.meta.engine === 'align'))
      );
      const isControlTruthy = (val: any) => val === true || val === 'on' || val === 'yes';
      const needsDepthTex = is3d && isControlTruthy(track.values?.cameraCustom) && isControlTruthy(track.values?.enableDoF);
      if (is3d !== (rt.camera instanceof THREE.PerspectiveCamera)) {
        rt.camera = is3d ? new THREE.PerspectiveCamera(50, 1, 1, 40000) : new THREE.OrthographicCamera();
      }
      if (Boolean(rt.target.depthTexture) !== needsDepthTex) {
        rt.target.dispose();
        rt.target = this.makeTarget(true, needsDepthTex);
      }
      if (track.kind === 'text') {
        if (rt.slots.length > 0) {
          rt.slots.forEach((slot) => {
            rt!.group.remove(slot.root);
            if (!rt!.r3fManaged) {
              slot.front.material.dispose();
              slot.back.material.dispose();
              slot.body.material.dispose();
            }
            this.disposeSlotCaption(slot);
            this.disposeSlotUnwoven(slot);
            this.disposeSlotCloth(slot); this.disposeSlotPaper(slot); this.disposeSlotMaterials(slot);
          });
          rt.slots = [];
          rt.countSig = -1;
          rt.assetSig = '';
        }
        if (rt.r3fManaged) {
          rt.r3fVersion++;
          this.r3f?.remove(track.id);
          rt.r3fManaged = false;
        }
        this.syncTextTrack(track, rt, s);
      } else if (track.kind === 'image') {
        if (rt.slots.length > 0) {
          rt.slots.forEach((slot) => {
            rt!.group.remove(slot.root);
            if (!rt!.r3fManaged) {
              slot.front.material.dispose();
              slot.back.material.dispose();
              slot.body.material.dispose();
            }
            this.disposeSlotCaption(slot);
            this.disposeSlotUnwoven(slot);
            this.disposeSlotCloth(slot); this.disposeSlotPaper(slot); this.disposeSlotMaterials(slot);
          });
          rt.slots = [];
          rt.countSig = -1;
          rt.assetSig = '';
        }
        this.syncImageTrack(track, rt, s);
      } else if (track.kind !== 'adjustment') {
        this.disposeTextTrack(rt);
        this.applyStudioLighting(rt, s.studioLighting || 'softbox');
        if (s.background && (s.background.source === 'color' || s.background.gradient)) {
          this.dynamicEnv.update(this.renderer, rt.scene, s.background);
        }
        this.syncTrackSlots(track, rt, s);
      }
    });
  }

  private syncTrackSlots(track: MotionTrack, rt: TrackRT3D, s: SceneState) {
    const meta = getTemplate(track.templateId).meta;
    const r3fManaged = meta.id.startsWith('box-');
    const repeat = meta.repeatAssets === true;
    const aspect = cardAspectFor(meta, s.width, s.height, s.cardShape);
    // Asked of the template — see the same call in lib/renderer.ts.
    const count = layerCountFor(track.templateId, track.values,
      { width: s.width, height: s.height, cardAspect: aspect });
    const pool = trackAssetIndices(track, s.assets).map((i) => s.assets[i]).filter(Boolean);
    const slotAspectFor = (asset?: SceneState['assets'][number]) =>
      asset?.cardRatio && asset.cardRatio !== 'auto' && meta.cardAspect !== 'canvas'
        ? cardAspectFor(meta, s.width, s.height, asset.cardRatio)
        : aspect;
    const assetSig = (repeat ? 'R|' : '') + 'A' + aspect.toFixed(4) + '|' +
      pool.map((a) => {
        const sa = slotAspectFor(a);
        return a.id + ':' + (a.url ?? '') + ':' + a.visible + ':' + sa.toFixed(4) + ':' + cropKey(a.url ?? '', sa, a.crop);
      }).join('|');
    if (!rt.r3fManaged && r3fManaged) {
      // Entering the R3F-managed Box from another WebGL template keeps the
      // same renderer and track runtime. Remove the previous native meshes
      // before mounting the portal, otherwise both effects remain in the
      // scene and look like duplicated/glitching images behind the box.
      rt.slots.forEach((slot) => {
        rt.group.remove(slot.root);
        slot.front.material.dispose();
        slot.back.material.dispose();
        slot.body.material.dispose();
        this.disposeSlotCaption(slot);
        this.disposeSlotUnwoven(slot);
        this.disposeSlotCloth(slot); this.disposeSlotPaper(slot); this.disposeSlotMaterials(slot);
      });
      rt.slots = [];
      rt.countSig = -1;
      rt.assetSig = '';
    }
    if (rt.r3fManaged && !r3fManaged) {
      rt.r3fVersion++;
      this.r3f?.remove(track.id);
      rt.slots = [];
      rt.countSig = -1;
    }
    rt.r3fManaged = r3fManaged;
    if (r3fManaged && count !== rt.countSig) {
      const version = ++rt.r3fVersion;
      const slots: Array<Slot3D | undefined> = new Array(count);
      this.r3f?.upsertBox({
        id: track.id,
        container: rt.group,
        count,
        planeGeometry: this.cardPlaneGeometry,
        bodyGeometry: this.cardBodyGeometry,
        register: (index, slot) => {
          if (rt.r3fVersion !== version || !rt.r3fManaged) return;
          slots[index] = slot ?? undefined;
          rt.slots = slots.filter((item): item is Slot3D => Boolean(item));
          // The first React commit can happen after this sync pass. Force the
          // next pass to bind textures to the newly materialized cards.
          queueMicrotask(() => {
            if (rt.r3fVersion !== version || !slot) return;
            rt.assetSig = '';
            this.lastSyncAssetsRef = null;
            this.onDirty?.();
          });
        },
      });
    }
    if (count === rt.countSig && assetSig === rt.assetSig) return;
    rt.countSig = count;
    rt.assetSig = assetSig;
    const shadowSize = count <= 24 ? 1024 : 512;
    if (rt.keyLight.shadow.mapSize.x !== shadowSize || rt.keyLight.shadow.mapSize.y !== shadowSize) {
      rt.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (rt.keyLight.shadow.map) {
        rt.keyLight.shadow.map.dispose();
        rt.keyLight.shadow.map = null;
      }
    }

    while (!r3fManaged && rt.slots.length < count) {
      const frontMaterial = new THREE.MeshStandardMaterial({
        transparent: true,
        roughness: 0.82,
        metalness: 0,
        emissive: 0xffffff,
        emissiveIntensity: 0.28,
        depthWrite: true,
        side: THREE.DoubleSide,
      });
      const backMaterial = new THREE.MeshStandardMaterial({
        color: 0x17171b,
        roughness: 0.9,
        metalness: 0,
        transparent: true,
        // Render the underside of the same deformed surface. Rotating a copy
        // of the mesh by 180 degrees mirrors the peel geometry, making the
        // coloured reverse appear on the opposite corner.
        side: THREE.BackSide,
      });
      frontMaterial.alphaToCoverage = true;
      backMaterial.alphaToCoverage = true;
      const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x24242a, roughness: 0.88, metalness: 0, transparent: true });
      const root = new THREE.Group();
      const body = new THREE.Mesh(this.cardBodyGeometry, bodyMaterial);
      const front = new THREE.Mesh(this.cardPlaneGeometry, frontMaterial);
      const back = new THREE.Mesh(this.cardPlaneGeometry, backMaterial);
      front.position.z = 0.501;
      back.position.z = -0.501;
      front.castShadow = front.receiveShadow = true;
      back.castShadow = back.receiveShadow = true;
      body.castShadow = body.receiveShadow = true;
      root.add(body, front, back);
      rt.group.add(root);
      rt.slots.push({ mesh: front, root, front, back, body, texW: 480, texH: 600, cornerR: -1, bindKey: '' });
    }
    while (!r3fManaged && rt.slots.length > count) {
      const slot = rt.slots.pop()!;
      rt.group.remove(slot.root);
      slot.front.material.dispose();
      slot.back.material.dispose();
      slot.body.material.dispose();
      this.disposeSlotCaption(slot);
      this.disposeSlotUnwoven(slot);
      this.disposeSlotCloth(slot); this.disposeSlotPaper(slot); this.disposeSlotMaterials(slot);
    }

    const placeholderLongEdge = 600;

    rt.slots.forEach((slot, i) => {
      let asset = pool[assetIndexForSlot(i, pool.length, repeat)];
      if (!asset && pool.length > 0) asset = pool[i % pool.length];
      const slotAspect = slotAspectFor(asset);
      const placeholderW = placeholderLongEdge * Math.min(1, slotAspect);
      const placeholderH = placeholderLongEdge * Math.min(1, 1 / slotAspect);
      const hasUrl = Boolean(asset && asset.url && asset.url.trim().length > 0);
      const binding = (asset && hasUrl)
        ? `${asset.id}|${cropKey(asset.url, slotAspect, asset.crop)}`
        : `placeholder|${i}|${slotAspect.toFixed(4)}`;
      const bindingChanged = slot.bindKey !== binding;
      slot.bindKey = binding;
      slot.assetId = asset?.id;
      if (bindingChanged) {
        // Never keep the previous slot's image visible while a new async
        // image/video is loading. A numbered placeholder is deterministic and
        // is replaced immediately when a cached source is available.
        let ph = this.placeholders.get(i);
        if (!ph) { ph = makePlaceholderTexture(String(i + 1)); this.placeholders.set(i, ph); }
        slot.front.material.map = ph;
        slot.front.material.emissiveMap = ph;
        slot.front.material.needsUpdate = true;
        // Keep the temporary plane at the newly selected shape. Using the old
        // fixed 4:5 dimensions here produced one visibly open/deformed Box
        // frame while the cropped texture was being rebuilt.
        slot.texW = placeholderW;
        slot.texH = placeholderH;
        slot.cornerR = -1;
      }
      if (!asset || !asset.visible || !hasUrl) {
        let ph = this.placeholders.get(i);
        if (!ph) { ph = makePlaceholderTexture(String(i + 1)); this.placeholders.set(i, ph); }
        slot.front.material.map = ph;
        slot.front.material.emissiveMap = ph;
        slot.front.material.needsUpdate = true;
        slot.texW = placeholderW; slot.texH = placeholderH;
      } else if (isVideoSource(asset.url, asset.kind)) {
        const { url, crop } = asset;
        const frozen = this.exportVideoFrames.get(url);
        if (frozen) {
          const { tex, fw, fh } = this.croppedView(url, frozen.texture, slotAspect, crop);
          slot.front.material.map = tex;
          slot.front.material.emissiveMap = tex;
          slot.front.material.needsUpdate = true;
          slot.texW = fw; slot.texH = fh;
          slot.cornerR = -1;
          return;
        }
        // Live video card: cover-crop via a per-(url,crop) VideoTexture that
        // wraps a shared <video>. A dedicated VideoTexture (not a clone) keeps
        // three's auto-update (requestVideoFrameCallback) working per slot.
        const video = this.getOrCreateVideo(url);
        const applyVid = (v: HTMLVideoElement) => {
          if (slot.bindKey !== binding) return;
          const vw = v.videoWidth, vh = v.videoHeight;
          if (!vw || !vh || !this.ready) return;
          const { fx, fy, fw, fh } = coverCrop(vw, vh, slotAspect, crop);
          const key = cropKey(url, slotAspect, crop);
          let tex = this.croppedCache.get(key);
          if (!tex) {
            const vt = new THREE.VideoTexture(v);
            vt.colorSpace = THREE.SRGBColorSpace;
            vt.repeat.set(fw / vw, fh / vh);
            vt.offset.set(fx / vw, 1 - (fy + fh) / vh); // three's V origin is bottom
            tex = vt;
            this.croppedCache.set(key, tex);
          }
          slot.front.material.map = tex;
          slot.front.material.emissiveMap = tex;
          slot.front.material.needsUpdate = true;
          slot.texW = fw; slot.texH = fh;
          slot.cornerR = -1; // aspect changed → rebuild the corner mask
          this.onDirty?.();
        };
        if (video.videoWidth) applyVid(video);
        else video.addEventListener('loadeddata', () => applyVid(video!), { once: true });
      } else {
        const { url, crop } = asset;
        const applyCropped = (base: THREE.Texture) => {
          if (slot.bindKey !== binding) return;
          const { tex, fw, fh } = this.croppedView(url, base, slotAspect, crop);
          slot.front.material.map = tex;
          slot.front.material.emissiveMap = tex;
          slot.front.material.needsUpdate = true;
          slot.texW = fw; slot.texH = fh;
          slot.cornerR = -1; // aspect changed → rebuild the corner mask
          this.onDirty?.();
        };
        this.loadTexture(url).then((tex) => {
          if (!tex || !this.ready || slot.bindKey !== binding) return;
          applyCropped(tex);
        }).catch(() => {});
      }
      if (bindingChanged) slot.cornerR = -1;
    });
  }

  private invalidateTracks() {
    this.lastSyncTracksRef = null;
    this.lastSyncAssetsRef = null;
    this.trackRTs.forEach((rt) => { rt.countSig = -1; rt.assetSig = ''; });
  }

  private destroyTrack(rt: TrackRT3D) {
    this.disposeCenterpiece(rt);
    this.disposeTextTrack(rt);
    rt.slots.forEach((slot) => {
      rt.group.remove(slot.root);
      if (!rt.r3fManaged) {
        slot.front.material.dispose();
        slot.back.material.dispose();
        slot.body.material.dispose();
      }
      this.disposeSlotCaption(slot);
      this.disposeSlotUnwoven(slot);
      this.disposeSlotCloth(slot); this.disposeSlotPaper(slot); this.disposeSlotMaterials(slot);
    });
    rt.slots = [];
    if (rt.keyLight.shadow.map) {
      rt.keyLight.shadow.map.dispose();
      rt.keyLight.shadow.map = null;
    }
    rt.target.dispose();
  }

  private getEnvironmentTexture(preset: 'softbox' | 'twilight' | 'warm'): THREE.Texture | null {
    if (!this.pmrem) return null;
    const cached = this.envMapCache.get(preset);
    if (cached) return cached.texture;

    let envRT: THREE.WebGLRenderTarget;
    if (preset === 'softbox') {
      const room = new RoomEnvironment();
      envRT = this.pmrem.fromScene(room, 0.04);
      room.dispose();
    } else if (preset === 'twilight') {
      const scene = new THREE.Scene();
      const cyanLight = new THREE.DirectionalLight(0x00e5ff, 4.0);
      cyanLight.position.set(-2, 3, 2);
      const magentaLight = new THREE.DirectionalLight(0xf43f5e, 5.0);
      magentaLight.position.set(3, -1, -2);
      const amb = new THREE.AmbientLight(0x0f0c29, 2.0);
      scene.add(cyanLight, magentaLight, amb);
      envRT = this.pmrem.fromScene(scene, 0.04);
    } else {
      const scene = new THREE.Scene();
      const goldenLight = new THREE.DirectionalLight(0xffedd5, 4.5);
      goldenLight.position.set(-2, 4, 3);
      const skyLight = new THREE.DirectionalLight(0xc7d2fe, 2.0);
      skyLight.position.set(3, -2, -2);
      const amb = new THREE.AmbientLight(0x28231d, 2.0);
      scene.add(goldenLight, skyLight, amb);
      envRT = this.pmrem.fromScene(scene, 0.04);
    }

    this.envMapCache.set(preset, envRT);
    return envRT.texture;
  }

  private applyStudioLighting(rt: TrackRT3D, preset: 'softbox' | 'twilight' | 'warm') {
    if (rt.currentLighting === preset) return;
    rt.currentLighting = preset;

    const envTex = this.getEnvironmentTexture(preset);
    if (envTex) {
      rt.scene.environment = envTex;
    }

    if (preset === 'softbox') {
      rt.keyLight.color.setHex(0xffffff);
      rt.keyLight.intensity = 2.4;
      rt.keyLight.position.set(-420, 560, 900);
      rt.fillLight.color.setHex(0xe8f0fe);
      rt.fillLight.intensity = 0.8;
      rt.hemi.color.setHex(0xffffff);
      rt.hemi.groundColor.setHex(0x202028);
      rt.hemi.intensity = 1.65;
      for (const slot of rt.slots) {
        slot.body.material.roughness = 0.65;
        slot.body.material.metalness = 0.15;
        slot.body.material.color.setHex(0x24242a);
        slot.front.material.roughness = 0.82;
        slot.front.material.metalness = 0.05;
      }
    } else if (preset === 'twilight') {
      rt.keyLight.color.setHex(0x00e5ff);
      rt.keyLight.intensity = 2.4;
      rt.keyLight.position.set(-450, 500, 850);
      rt.fillLight.color.setHex(0xf43f5e);
      rt.fillLight.intensity = 2.8;
      rt.hemi.color.setHex(0x1e1b4b);
      rt.hemi.groundColor.setHex(0x080612);
      rt.hemi.intensity = 1.3;
      for (const slot of rt.slots) {
        slot.body.material.roughness = 0.28;
        slot.body.material.metalness = 0.52;
        slot.body.material.color.setHex(0x1a1626);
        slot.front.material.roughness = 0.5;
        slot.front.material.metalness = 0.15;
      }
    } else if (preset === 'warm') {
      rt.keyLight.color.setHex(0xffedd5);
      rt.keyLight.intensity = 2.8;
      rt.keyLight.position.set(-380, 580, 880);
      rt.fillLight.color.setHex(0xc7d2fe);
      rt.fillLight.intensity = 1.2;
      rt.hemi.color.setHex(0xffedd5);
      rt.hemi.groundColor.setHex(0x1c1917);
      rt.hemi.intensity = 1.5;
      for (const slot of rt.slots) {
        slot.body.material.roughness = 0.38;
        slot.body.material.metalness = 0.3;
        slot.body.material.color.setHex(0x282320);
        slot.front.material.roughness = 0.65;
        slot.front.material.metalness = 0.08;
      }
    }
  }

  // Rounded corners via a cached alpha mask (Pixi uses a stencil mask).
  private applyCorner(slot: Slot3D, cornerRadiusPct: number) {
    const fracR = clamp(cornerRadiusPct / 100, 0, 1);
    if (slot.cornerR === fracR) return;
    slot.cornerR = fracR;
    if (fracR === 0) {
      slot.front.material.alphaMap = null;
      slot.back.material.alphaMap = null;
      slot.front.material.needsUpdate = true;
      slot.back.material.needsUpdate = true;
      return;
    }
    const aspect = slot.texW / Math.max(1, slot.texH);
    const key = `${fracR.toFixed(2)}|${aspect.toFixed(2)}`;
    let map = this.cornerMaps.get(key);
    if (!map) { map = makeCornerAlphaMap(fracR, aspect); this.cornerMaps.set(key, map); }
    slot.front.material.alphaMap = map;
    slot.back.material.alphaMap = map;
    slot.front.material.needsUpdate = true;
    slot.back.material.needsUpdate = true;
  }

  // Backdrop + HUD (logo, safe-area) sync from the store.
  private syncScenery() {
    const s = useSceneStore.getState();

    // Background parity with Pixi: solid, gradient, uploaded image, or an
    // asset reflected from the active motion layer, or transparent.
    const isTransparent = s.background.source === 'transparent';
    const rawAlpha = isTransparent ? 0 : (s.background.alpha ?? 100);
    const alphaPct = (rawAlpha > 0 && rawAlpha <= 1) ? rawAlpha * 100 : rawAlpha;
    const bgAlpha = Math.max(0, Math.min(1, alphaPct / 100));
    if (isTransparent || bgAlpha === 0) {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
    } else if (s.background.source === 'shader') {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
    } else if (s.background.source === 'color' && (s.background.gradient || (s.background.noise ?? 0) > 0)) {
      const spec = s.background.gradient
        ? normalizeGradientSpec(s.background.gradientSpec, s.background.color, s.background.color2)
        : normalizeGradientSpec(
            {
              mode: 'basic',
              shape: 'linear',
              noise: s.background.noise ?? 0,
            },
            s.background.color,
            s.background.color,
          );
      const phase = ((s.frame / Math.max(1, s.duration * s.fps)) % 1 + 1) % 1;
      const [rw, rh] = advancedRasterSize(this.width, this.height, gradientRasterMaxEdge(spec));
      const sig = `${rw}x${rh}|${gradientSignature(spec, phase)}`;
      if (this.gradientSig !== sig) {
        const resized = !this.gradientCanvas || this.gradientCanvas.width !== rw || this.gradientCanvas.height !== rh;
        let gradientCanvas = this.gradientCanvas;
        if (!gradientCanvas || resized) {
          gradientCanvas = document.createElement('canvas');
          this.gradientCanvas = gradientCanvas;
        }
        paintGradientCanvas(gradientCanvas, spec, rw, rh, phase);
        let gradientTex = this.gradientTex;
        if (!gradientTex || resized) {
          gradientTex?.dispose();
          gradientTex = new THREE.CanvasTexture(gradientCanvas);
          gradientTex.colorSpace = THREE.SRGBColorSpace;
          this.gradientTex = gradientTex;
        }
        gradientTex.needsUpdate = true;
        this.gradientSig = sig;
      }
      this.scene.background = this.gradientTex;
      this.renderer.setClearColor(0x000000, bgAlpha);
    } else if (s.background.source === 'image' && s.background.imageUrl) {
      this.syncBackgroundTexture(s.background.imageUrl, s.background.blur, s.background.imageFit, s.background.color);
    } else if (s.background.source === 'card') {
      const active = s.tracks.find((track) => track.id === s.activeTrackId) ?? s.tracks.find((track) => track.visible);
      const assetIndex = active ? trackAssetIndices(active, s.assets)[0] : undefined;
      const url = assetIndex === undefined ? null : s.assets[assetIndex]?.url;
      if (url && !isVideoSource(url, s.assets[assetIndex!]?.kind)) this.syncBackgroundTexture(url, s.background.blur, s.background.imageFit, s.background.color);
      else {
        this.scene.background = new THREE.Color(s.background.color);
        this.renderer.setClearColor(new THREE.Color(s.background.color), bgAlpha);
      }
    } else {
      if (bgAlpha < 1) {
        this.scene.background = null;
        this.renderer.setClearColor(new THREE.Color(s.background.color), bgAlpha);
      } else {
        this.scene.background = new THREE.Color(s.background.color);
        this.renderer.setClearColor(new THREE.Color(s.background.color), 1);
      }
    }

    // HUD ortho camera matches the logical canvas (y up; positions flipped)
    this.hudCam.left = -this.width / 2;
    this.hudCam.right = this.width / 2;
    this.hudCam.top = this.height / 2;
    this.hudCam.bottom = -this.height / 2;
    this.hudCam.updateProjectionMatrix();

    // safe-area guide (5% inset, cyan) — mirrors the Pixi overlay
    if (s.safeArea) {
      if (!this.safeLine) {
        const geo = new THREE.BufferGeometry();
        const mat = new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.6 });
        this.safeLine = new THREE.LineLoop(geo, mat);
        this.hud.add(this.safeLine);
      }
      const mx = this.width * 0.05, my = this.height * 0.05;
      const w2 = this.width / 2 - mx, h2 = this.height / 2 - my;
      this.safeLine.geometry.setFromPoints([
        new THREE.Vector3(-w2, -h2, 0), new THREE.Vector3(w2, -h2, 0),
        new THREE.Vector3(w2, h2, 0), new THREE.Vector3(-w2, h2, 0),
      ]);
      this.safeLine.visible = true;
    } else if (this.safeLine) {
      this.safeLine.visible = false;
    }

    // logo overlay in the chosen corner
    if (s.logo.url) {
      if (!this.logoMesh) {
        this.logoMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false })
        );
        this.hud.add(this.logoMesh);
      }
      if (this.logoUrl !== s.logo.url) {
        const reqUrl = s.logo.url;
        this.logoUrl = reqUrl;
        loadImage(reqUrl).then((img) => {
          if (!img || !this.ready || this.destroyed || !this.logoMesh || this.logoUrl !== reqUrl) return;
          const prevMap = this.logoMesh.material.map;
          const tex = new THREE.Texture(img);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          this.logoMesh.material.map = tex;
          this.logoMesh.material.needsUpdate = true;
          if (prevMap) prevMap.dispose();
          this.logoMesh.userData.aspect = img.width / img.height;
          this.onDirty?.();
        }).catch(() => {});
      }
      const aspect: number = this.logoMesh.userData.aspect ?? 1;
      const size = s.logo.size;
      const w = aspect >= 1 ? size : size * aspect;
      const h = aspect >= 1 ? size / aspect : size;
      const pad = 24;
      const px = s.logo.position.includes('r') ? this.width / 2 - pad - w / 2 : -this.width / 2 + pad + w / 2;
      const py = s.logo.position.startsWith('t') ? this.height / 2 - pad - h / 2 : -this.height / 2 + pad + h / 2;
      this.logoMesh.position.set(px, py, 0);
      this.logoMesh.scale.set(w, h, 1);
      this.logoMesh.visible = !!this.logoMesh.material.map;
    } else if (this.logoMesh) {
      this.logoMesh.visible = false;
    }
  }

  private disposeSlotCaption(slot: Slot3D) {
    if (slot.captionMesh) {
      // Do NOT dispose slot.captionMesh.geometry — it shares this.cardPlaneGeometry
      (slot.captionMesh.material as THREE.Material)?.dispose();
      slot.root.remove(slot.captionMesh);
      slot.captionMesh = undefined;
    }
    if (slot.captionTex) {
      slot.captionTex.dispose();
      slot.captionTex = undefined;
    }
    slot.captionCanvas = undefined;
    slot.captionSig = undefined;
  }

  private cacheBentGeometry(key: string, geometry: THREE.BufferGeometry): THREE.BufferGeometry {
    this.bentCardGeometries.set(key, geometry);
    if (this.bentCardGeometries.size > this.MAX_BENT_GEOMETRIES) {
      const oldestKey = this.bentCardGeometries.keys().next().value;
      if (oldestKey !== undefined && oldestKey !== key) {
        const oldGeo = this.bentCardGeometries.get(oldestKey);
        // Only dispose if not currently bound to any active slot
        let inUse = false;
        if (oldGeo) {
          for (const rt of this.trackRTs.values()) {
            for (const sl of rt.slots) {
              if (sl.front.geometry === oldGeo || sl.back.geometry === oldGeo) { inUse = true; break; }
            }
            if (inUse) break;
          }
          if (!inUse) {
            oldGeo.dispose();
            this.bentCardGeometries.delete(oldestKey);
          }
        }
      }
    }
    return geometry;
  }

  private disposeSlotUnwoven(slot: Slot3D) {
    if (slot.unwovenMesh) {
      (slot.unwovenMesh.material as THREE.Material)?.dispose();
      slot.root.remove(slot.unwovenMesh);
      slot.unwovenMesh = undefined;
    }
  }

  private disposeSlotCloth(slot: Slot3D) {
    if (slot.clothMesh) {
      slot.clothMesh.material.dispose();
      slot.root.remove(slot.clothMesh);
      slot.clothMesh = undefined;
    }
  }

  private disposeSlotPaper(slot: Slot3D) {
    if (slot.paperMesh) {
      slot.paperMesh.geometry.dispose();
      slot.paperMesh.material.dispose();
      slot.root.remove(slot.paperMesh);
      slot.paperMesh = undefined;
    }
  }

  private disposeSlotMaterials(slot: Slot3D) {
    if (slot.frontMatMesh) {
      slot.frontMatMesh.material.dispose();
      slot.root.remove(slot.frontMatMesh);
      slot.frontMatMesh = undefined;
      slot.frontMatId = undefined;
    }
    if (slot.backMatMesh) {
      slot.backMatMesh.material.dispose();
      slot.root.remove(slot.backMatMesh);
      slot.backMatMesh = undefined;
      slot.backMatId = undefined;
    }
  }

  private syncSlot3DCaption(
    slot: Slot3D,
    assetName: string,
    cStyle: SceneState['captions'],
    norm: number,
    trackAlpha: number,
  ) {
    if (!slot || !slot.root) return;
    if (!cStyle?.enabled) {
      if (slot.captionMesh) slot.captionMesh.visible = false;
      return;
    }

    const cardOpacity = slot.front?.material?.opacity ?? 1;
    const globalOpacity = Math.max(0, Math.min(100, cStyle.opacity ?? 100)) / 100;
    const finalAlpha = globalOpacity * cardOpacity * trackAlpha;

    if (finalAlpha <= 0.01 || !slot.root.visible) {
      if (slot.captionMesh) slot.captionMesh.visible = false;
      return;
    }

    const fontWeightMap: Record<string, string> = {
      Light: '300',
      Regular: '400',
      Medium: '500',
      Bold: '700',
    };
    const fontWeight = fontWeightMap[cStyle.style] ?? '400';
    const fontFamily = cStyle.font ? (cStyle.font.includes(' ') && !cStyle.font.includes('"') ? `"${cStyle.font}", sans-serif` : `${cStyle.font}, sans-serif`) : 'Inter, sans-serif';
    const colorHex = '#' + (cStyle.color || 'ffffff').replace(/^#/, '');
    const baseSize = cStyle.size && cStyle.size >= 12 ? cStyle.size : (cStyle.size ? cStyle.size * 2.5 : 24);
    const padding = cStyle.padding ?? 12;
    const align = cStyle.align ?? 'center';
    const sig = `${assetName}|${cStyle.style}|${cStyle.font}|${cStyle.color}|${baseSize}|${align}`;

    if (!slot.captionCanvas) {
      slot.captionCanvas = document.createElement('canvas');
    }

    if (slot.captionSig !== sig) {
      slot.captionSig = sig;
      const canvas = slot.captionCanvas;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // High-DPI texture rendering for sharp text
        const renderFontSize = Math.max(24, Math.round(baseSize * 2));
        ctx.font = `${fontWeight} ${renderFontSize}px ${fontFamily}`;
        const metrics = ctx.measureText(assetName);
        const textW = Math.ceil(metrics.width);
        const padX = Math.round(renderFontSize * 0.4);
        const padY = Math.round(renderFontSize * 0.25);
        canvas.width = Math.max(16, textW + padX * 2);
        canvas.height = Math.max(16, Math.ceil(renderFontSize * 1.3) + padY * 2);

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = `${fontWeight} ${renderFontSize}px ${fontFamily}`;
        ctx.fillStyle = colorHex;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(assetName, canvas.width / 2, canvas.height / 2);

        if (!slot.captionTex) {
          slot.captionTex = new THREE.CanvasTexture(canvas);
          slot.captionTex.colorSpace = THREE.SRGBColorSpace;
          slot.captionTex.minFilter = THREE.LinearFilter;
          slot.captionTex.magFilter = THREE.LinearFilter;
          slot.captionTex.generateMipmaps = false;
        } else {
          slot.captionTex.needsUpdate = true;
        }
      }
    }

    if (!slot.captionMesh && slot.captionTex) {
      const mat = new THREE.MeshBasicMaterial({
        map: slot.captionTex,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.FrontSide,
      });
      slot.captionMesh = new THREE.Mesh(this.cardPlaneGeometry, mat);
      slot.root.add(slot.captionMesh);
    }

    if (slot.captionMesh && slot.captionCanvas && slot.captionCanvas.height > 0) {
      slot.captionMesh.visible = true;
      slot.captionMesh.material.opacity = finalAlpha;

      if (cStyle.blend === 'add') {
        slot.captionMesh.material.blending = THREE.AdditiveBlending;
      } else if (cStyle.blend === 'multiply') {
        slot.captionMesh.material.blending = THREE.MultiplyBlending;
      } else {
        slot.captionMesh.material.blending = THREE.NormalBlending;
      }

      // World sizing at base scale
      const aspect = slot.captionCanvas.width / slot.captionCanvas.height;
      const worldH = baseSize * 1.4;
      const worldW = worldH * aspect;

      // Local dimensions in slot.root coordinates
      const baseCardW = Math.max(1, slot.texW * norm);
      const baseCardH = Math.max(1, slot.texH * norm);
      const localQuadW = worldW / baseCardW;
      const localQuadH = worldH / baseCardH;

      slot.captionMesh.scale.set(localQuadW, localQuadH, 1);

      const localPaddingY = padding / baseCardH;
      const localY = -0.5 - localPaddingY - (localQuadH / 2);

      let localX = 0;
      if (align === 'left') {
        localX = -0.5 + (localQuadW / 2);
      } else if (align === 'right') {
        localX = 0.5 - (localQuadW / 2);
      }

      const frontZ = slot.front?.position?.z ?? 0;
      const localZ = frontZ + 0.005;

      slot.captionMesh.position.set(localX, localY, localZ);
    }
  }

  getFrameState(frame: number) {
    if (!this.ready) return;
    const s = useSceneStore.getState();
    this.syncAssets();
    // live loop/hold behaviour follows the scene setting
    this.videoEls.forEach((v) => { v.loop = s.videoEnd !== 'hold'; });
    this.syncScenery();

    const sceneTotal = Math.max(1, Math.round(s.duration * s.fps));
    s.tracks.forEach((motionTrack) => {
      const runtime = this.trackRTs.get(motionTrack.id);
      if (runtime) {
        if (motionTrack.kind === 'text') {
          this.updateTextTrackState(motionTrack, runtime, frame, sceneTotal, s);
        } else if (motionTrack.kind === 'image') {
          this.updateImageTrackState(motionTrack, runtime, frame, sceneTotal, s);
        } else {
          this.updateTrackState(motionTrack, runtime, frame, sceneTotal, s);
        }
      }
    });
    this.syncSelectionOverlay(s);
  }

  private syncBackgroundTexture(url: string, blur: number, imageFit?: 'fit' | 'fill' | 'contain' | 'cover', bgColor?: string) {
    const sig = `${url}|${this.width}x${this.height}|${Math.max(0, blur)}|${imageFit ?? 'fit'}|${bgColor ?? ''}`;
    if (sig === this.backgroundSig) {
      if (this.backgroundTex) this.scene.background = this.backgroundTex;
      return;
    }
    this.backgroundSig = sig;
    const generation = ++this.backgroundGeneration;
    loadImage(url).then((img) => {
      if (!img || !this.ready || generation !== this.backgroundGeneration) return;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, this.width);
      canvas.height = Math.max(2, this.height);
      const g = canvas.getContext('2d');
      if (!g) return;

      const fitMode = imageFit ?? 'fit';
      let w = canvas.width;
      let h = canvas.height;
      let x = 0;
      let y = 0;

      if (fitMode === 'fill') {
        w = canvas.width;
        h = canvas.height;
        x = 0;
        y = 0;
      } else if (fitMode === 'contain') {
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        w = img.width * scale;
        h = img.height * scale;
        x = (canvas.width - w) / 2;
        y = (canvas.height - h) / 2;
      } else {
        // 'fit' or 'cover'
        const scale = Math.max(canvas.width / img.width, canvas.height / img.height) * 1.05;
        w = img.width * scale;
        h = img.height * scale;
        x = (canvas.width - w) / 2;
        y = (canvas.height - h) / 2;
      }

      if (bgColor) {
        g.fillStyle = bgColor;
        g.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        g.clearRect(0, 0, canvas.width, canvas.height);
      }

      g.filter = blur > 0 ? `blur(${Math.max(0, blur)}px)` : 'none';
      g.drawImage(img, x, y, w, h);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.backgroundTex?.dispose();
      this.backgroundTex = texture;
      this.scene.background = texture;
      this.onDirty?.();
    }).catch(() => {});
  }

  private applyPhysicalPose(
    slot: Slot3D,
    t: LayerTransform3D,
    norm: number,
    localFrame: number = 0,
    localTotal: number = 1,
    fps: number = 30,
    bgColor?: string,
    slotIndex: number = 0
  ) {
    const alpha = clamp(t.alpha, 0, 1);
    const thickness = Math.max(0, t.thickness ?? 0);
    const bend = clamp(t.bend ?? 0, -0.45, 0.45);
    const bendY = clamp(t.bendY ?? 0, -0.45, 0.45);
    const bent = Math.abs(bend) > 0.0001 || Math.abs(bendY) > 0.0001;
    const curl = clamp(t.curl ?? 0, -Math.PI * 2.4, Math.PI * 2.4);
    const curled = Math.abs(curl) > 0.001;
    const cornerPeel = clamp(t.cornerPeel ?? 0, 0, 1);
    const peeling = cornerPeel > 0.0001;
    const stickerRolling = Number.isFinite(t.stickerPeelFront)
      && Number.isFinite(t.stickerCurlRadius)
      && (t.stickerCurlRadius ?? 0) > 0;
    const peelSoftness = clamp(t.peelSoftness ?? 0, 0, 1);
    const physical = thickness > 0.05 && !bent && !curled && !peeling && !stickerRolling;
    const exposure = clamp(t.materialExposure ?? 1, 0.25, 2.5);
    const shadow = (t.shadowStrength ?? 0) > 0.02;
    const customBackfaceColor = typeof t.backfaceColor === 'string' && t.backfaceColor.length > 0;
    const backMatId = t.backfaceMaterial?.id && t.backfaceMaterial.id !== 'none' ? t.backfaceMaterial.id : undefined;
    const frontMatId = t.material?.id && t.material.id !== 'none' ? t.material.id : undefined;
    const customBackface = customBackfaceColor || Boolean(backMatId);

    const pivotX = t.pivot?.x ?? 0;
    const pivotY = t.pivot?.y ?? 0;
    const pivotZ = t.pivot?.z ?? 0;

    const cardWidth = slot.texW * norm * t.scale * (t.scaleX ?? 1);
    const cardHeight = slot.texH * norm * t.scale * (t.scaleY ?? 1);

    slot.root.position.set(
      t.x + pivotX * cardWidth,
      -(t.y - pivotY * cardHeight),
      t.z + pivotZ * cardWidth,
    );
    if (t.quaternion) {
      slot.root.quaternion.set(t.quaternion.x, t.quaternion.y, t.quaternion.z, t.quaternion.w).normalize();
    } else {
      slot.root.rotation.set(t.rotationX ?? 0, t.rotationY ?? 0, t.rotationZ ?? 0);
    }
    slot.root.scale.set(
      cardWidth,
      cardHeight,
      t.paper?.enabled ? cardWidth : t.cloth?.enabled ? cardWidth : (bent || curled || peeling || stickerRolling) ? cardWidth : physical ? thickness : 1,
    );

    if (t.unwoven) {
      if (!slot.unwovenMesh) {
        const unwovenMat = new THREE.ShaderMaterial({
          vertexShader: UNWOVEN_VERTEX_SHADER,
          fragmentShader: UNWOVEN_FRAGMENT_SHADER,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          uniforms: {
            uMap: { value: null },
            uTime: { value: 0 },
            uHalfWidth: { value: this.width * 0.5 },
            uZone: { value: 200 },
            uStrength: { value: 1.0 },
            uWobble: { value: 1.0 },
            uSeed: { value: 0.0 },
            uCardSize: { value: new THREE.Vector2(cardWidth, cardHeight) },
            uRadius: { value: 18.0 },
            uImageAspect: { value: 0.75 },
            uBleach: { value: 0.8 },
            uBgColor: { value: new THREE.Color(bgColor ?? '#0f0f12') },
            uOpacity: { value: 1.0 },
          },
        });
        slot.unwovenMesh = new THREE.Mesh(this.cardPlaneGeometry, unwovenMat);
        slot.unwovenMesh.frustumCulled = false;
        slot.root.add(slot.unwovenMesh);
      }

      const threads = Math.max(4, Math.min(64, Math.round(t.unwovenThreads ?? 26)));
      const segments = Math.max(4, Math.min(64, Math.round(t.unwovenSegments ?? 20)));
      const ribbonGeo = getRibbonGeometry(threads, segments);
      if (slot.unwovenMesh.geometry !== ribbonGeo) {
        slot.unwovenMesh.geometry = ribbonGeo;
      }

      const u = slot.unwovenMesh.material.uniforms;
      u.uMap.value = slot.front.material.map;

      // Deterministic time for seamless loop flutter
      const tNorm = localFrame / Math.max(1, localTotal);
      const loopWaves = Math.max(1, Math.round((localTotal / Math.max(1, fps)) * 1.5));
      u.uTime.value = tNorm * loopWaves * Math.PI * 2;

      u.uHalfWidth.value = this.width * 0.5;
      u.uZone.value = t.unwovenZone ?? Math.min(this.width * 0.26, 380);
      u.uStrength.value = t.unwovenTearStrength ?? 1.0;
      u.uWobble.value = t.unwovenWobble ?? 1.0;
      u.uSeed.value = t.unwovenSeed ?? (slotIndex + 1) * 0.731;
      u.uCardSize.value.set(cardWidth, cardHeight);
      u.uRadius.value = t.unwovenRadius ?? 18;
      u.uImageAspect.value = (slot.texW && slot.texH) ? (slot.texW / slot.texH) : 0.75;
      u.uBleach.value = (t.unwovenBleach ?? 80) / 100;
      u.uBgColor.value.set(bgColor ?? '#0f0f12');
      u.uOpacity.value = alpha;

      slot.unwovenMesh.visible = alpha > 0.001;
      slot.front.visible = false;
      slot.back.visible = false;
      slot.body.visible = false;
      if (slot.frontMatMesh) slot.frontMatMesh.visible = false;
      if (slot.backMatMesh) slot.backMatMesh.visible = false;
      slot.root.visible = alpha > 0.001 && t.scale > 0.0001;
      return;
    }

    if (slot.unwovenMesh) {
      slot.unwovenMesh.visible = false;
    }
    if (t.cloth?.enabled) {
      if (!slot.clothMesh) {
        const material = new THREE.ShaderMaterial({
          vertexShader: CLOTH_VERTEX_SHADER,
          fragmentShader: CLOTH_FRAGMENT_SHADER,
          uniforms: {
            uMap: { value: null }, uMapTransform: { value: new THREE.Matrix3() }, uTime: { value: 0 },
            uSeed: { value: 1 }, uWind: { value: 1 }, uStiffness: { value: 1 }, uCarryLag: { value: 1 },
            uDrape: { value: 0.7 }, uFlutter: { value: 0.35 }, uFold: { value: 0.42 }, uVelocity: { value: new THREE.Vector2() },
            uWeave: { value: 0.65 }, uSheen: { value: 0.55 }, uGloss: { value: 0.42 }, uRadius: { value: 0.02 }, uOpacity: { value: 1 }, uDim: { value: 0 },
          },
          transparent: true, side: THREE.DoubleSide, depthWrite: false,
        });
        slot.clothMesh = new THREE.Mesh(getClothPlaneGeometry(), material);
        slot.clothMesh.frustumCulled = false;
        slot.root.add(slot.clothMesh);
      }
      const u = slot.clothMesh.material.uniforms;
      const map = slot.front.material.map;
      u.uMap.value = map;
      if (map) { map.updateMatrix(); u.uMapTransform.value.copy(map.matrix); }
      const fabric = t.cloth;
      const tNorm = localFrame / Math.max(1, localTotal);
      u.uTime.value = tNorm * Math.max(1, Math.round(localTotal / Math.max(1, fps))) * Math.PI * 2;
      u.uSeed.value = fabric.seed ?? slotIndex + 1;
      u.uWind.value = fabric.wind ?? 1; u.uStiffness.value = fabric.stiffness ?? 1;
      u.uCarryLag.value = fabric.carryLag ?? 1; u.uDrape.value = fabric.drape ?? 0.7;
      u.uFlutter.value = fabric.flutter ?? 0.35; u.uFold.value = fabric.fold ?? 0.42;
      u.uVelocity.value.set(fabric.velocityX ?? 0, fabric.velocityY ?? 0);
      u.uWeave.value = (fabric.weave ?? 0.65) * 0.16;
      u.uSheen.value = fabric.sheen ?? 0.55; u.uGloss.value = fabric.gloss ?? 0.42;
      u.uRadius.value = clamp((fabric.radius ?? 6) / Math.max(1, Math.min(slot.texW * norm, slot.texH * norm)), 0, 0.45);
      u.uOpacity.value = alpha; u.uDim.value = t.dim ?? 0;
      slot.clothMesh.visible = alpha > 0.001;
      slot.front.visible = false; slot.back.visible = false; slot.body.visible = false;
      if (slot.frontMatMesh) slot.frontMatMesh.visible = false;
      if (slot.backMatMesh) slot.backMatMesh.visible = false;
      slot.root.visible = alpha > 0.001 && t.scale > 0.0001;
      return;
    }
    if (slot.clothMesh) slot.clothMesh.visible = false;
    if (t.paper?.enabled) {
      const pCfg = t.paper;
      const sheetAspect = Math.max(0.35, Math.min(3.0, cardHeight / Math.max(1, cardWidth)));
      const bake = requestPaperBake(sheetAspect, pCfg.density, pCfg.sharpness, pCfg.variants, this.onPaperBakeReady);
      if (bake) {
        let sampler = this.paperSamplers.get(bake.key);
        if (!sampler) {
          sampler = new CrumpleSampler(bake);
          this.paperSamplers.set(bake.key, sampler);
          if (this.paperSamplers.size > 8) {
            const firstKey = this.paperSamplers.keys().next().value;
            if (firstKey) this.paperSamplers.delete(firstKey);
          }
        }
        if (!slot.paperMesh) {
          slot.paperMesh = new THREE.Mesh(new THREE.BufferGeometry(), createPaperMaterial());
          slot.paperMesh.frustumCulled = false;
          slot.root.add(slot.paperMesh);
        }
        const lightRad = ((pCfg.shadow?.lightAngle ?? -30) * Math.PI) / 180;
        const lightDir = new THREE.Vector3(Math.sin(lightRad) * 0.35, Math.cos(lightRad) * 0.35, 0.87).normalize();
        const keyInt = crumpleKeyIntensity(pCfg.texture);
        const meanIrr = sampler.sampleIntoGeometry(
          slot.paperMesh.geometry,
          pCfg.variantIndex,
          pCfg.amount,
          pCfg.memory,
          pCfg.sharpness,
          lightDir,
          keyInt,
        );
        const u = slot.paperMesh.material.uniforms;
        const map = slot.front.material.map;
        u.uMap.value = map;
        if (map) { map.updateMatrix(); u.uMapTransform.value.copy(map.matrix); }
        u.uHasMap2.value = 0;
        u.uSwap.value = pCfg.swapProgress ?? 0;
        u.uPrintedBack.value = pCfg.faces === 'double' ? 1 : 0;
        u.uBackMat.value = pCfg.faces === 'material' ? paperBackMaterialCode(pCfg.backfaceMaterial) : 0;
        u.uTime.value = localFrame / Math.max(1, fps);
        u.uBackface.value.set(pCfg.backfaceColor || '#ffffff');
        u.uLightDir.value.copy(lightDir);
        u.uKeyIntensity.value = keyInt;
        u.uRoughness.value = crumpleRoughness(pCfg.texture);
        const lightingMask = clamp((pCfg.amount + pCfg.memory) / 0.35, 0, 1);
        const smoothLight = lightingMask * lightingMask * (3 - 2 * lightingMask);
        u.uPaperLighting.value = smoothLight;
        u.uPaperGain.value = 1 + (Math.PI / Math.max(0.05, meanIrr) - 1) * (1 - clamp(pCfg.amount, 0, 1));
        u.uRadius.value = clamp((pCfg.cornerRadius / 100) * 0.5, 0, 0.48);
        u.uSquircle.value = pCfg.squircle ? 1 : 0;
        u.uOpacity.value = alpha;
        u.uDim.value = t.dim ?? 0;
        slot.paperMesh.visible = alpha > 0.001;
        slot.front.visible = false; slot.back.visible = false; slot.body.visible = false;
        if (slot.frontMatMesh) slot.frontMatMesh.visible = false;
        if (slot.backMatMesh) slot.backMatMesh.visible = false;
        slot.root.visible = alpha > 0.001 && t.scale > 0.0001;
        return;
      }
    }
    if (slot.paperMesh) slot.paperMesh.visible = false;
    if (stickerRolling) {
      const quantizedFront = Math.round((t.stickerPeelFront ?? 0) * 180) / 180;
      const quantizedRadius = Math.round((t.stickerCurlRadius ?? 0.15) * 180) / 180;
      const quantizedDirection = Math.round((t.peelDirection ?? 50) * 2) / 2;
      const key = `sticker-roll:${quantizedFront.toFixed(4)}:${quantizedRadius.toFixed(4)}:${quantizedDirection.toFixed(1)}`;
      let geometry = this.bentCardGeometries.get(key);
      if (!geometry) {
        geometry = this.cacheBentGeometry(key, makeStickerRollGeometry(quantizedFront, quantizedRadius, quantizedDirection));
      }
      slot.front.geometry = geometry;
      slot.back.geometry = geometry;
    } else if (peeling) {
      const progressSteps = 180;
      const quantizedProgress = Math.round(cornerPeel * progressSteps) / progressSteps;
      const quantizedAngle = Math.round((t.peelAngle ?? Math.PI * 0.78) * 64) / 64;
      const quantizedCurl = Math.round(curl * 64) / 64;
      const quantizedDirection = Math.round((t.peelDirection ?? 50) * 2) / 2;
      const quantizedSoftness = Math.round(peelSoftness * 32) / 32;
      const key = `peel:${quantizedProgress.toFixed(3)}:${quantizedAngle.toFixed(3)}:${quantizedCurl.toFixed(3)}:${quantizedDirection.toFixed(1)}:${quantizedSoftness.toFixed(3)}`;
      let geometry = this.bentCardGeometries.get(key);
      if (!geometry) {
        geometry = this.cacheBentGeometry(key, makeCornerPeelGeometry(
          quantizedProgress,
          quantizedAngle,
          quantizedCurl,
          quantizedDirection,
          quantizedSoftness,
        ));
      }
      slot.front.geometry = geometry;
      slot.back.geometry = geometry;
    } else if (curled) {
      const quantized = Math.round(curl * 60) / 60;
      const key = `curl:${quantized.toFixed(3)}`;
      let geometry = this.bentCardGeometries.get(key);
      if (!geometry) {
        geometry = this.cacheBentGeometry(key, makeCurlPlaneGeometry(quantized));
      }
      slot.front.geometry = geometry;
      slot.back.geometry = geometry;
    } else if (bent) {
      const key = `${bend.toFixed(3)}:${bendY.toFixed(3)}`;
      let geometry = this.bentCardGeometries.get(key);
      if (!geometry) {
        geometry = this.cacheBentGeometry(key, makeBentPlaneGeometry(bend, bendY));
      }
      slot.front.geometry = geometry;
      slot.back.geometry = geometry;
    } else {
      slot.front.geometry = this.cardPlaneGeometry;
      slot.back.geometry = this.cardPlaneGeometry;
    }
    slot.front.position.set(-pivotX, pivotY, physical ? 0.501 : 0);
    slot.root.renderOrder = Math.round((t.zBias ?? 0) * 100);
    slot.front.renderOrder = slot.root.renderOrder;
    slot.front.material.side = customBackface ? THREE.FrontSide : THREE.DoubleSide;
    slot.front.material.opacity = alpha;
    slot.front.material.depthWrite = alpha > 0.995 && slot.front.material.blending === THREE.NormalBlending;
    // `dim` darkens a card that is merely FAR, without touching its opacity —
    // fading such a card on alpha lets whatever is behind it show through, and
    // a ring then reads as glass rather than as depth. It is deliberately
    // separate from `exposure`: exposure is lighting, and the branch below
    // ignores lighting entirely to keep flat cards colour-accurate.
    const lit = 1 - clamp(t.dim ?? 0, 0, 1);
    if (physical) {
      const e = exposure * lit;
      slot.front.material.color.setRGB(e, e, e);
      slot.front.material.emissiveIntensity = (0.08 + exposure * 0.08) * lit;
      slot.front.material.envMapIntensity = 0.65;
    } else {
      // Match CSS 3D panels: the source image stays color-accurate while its
      // geometry supplies the perspective. Only cards with thickness are lit —
      // so here `dim` is the ONLY thing that may darken the image.
      slot.front.material.color.setRGB(0, 0, 0);
      slot.front.material.emissiveIntensity = lit;
      slot.front.material.envMapIntensity = 0;
    }
    slot.front.castShadow = shadow;
    slot.front.receiveShadow = shadow;

    const cardAspect = cardWidth / Math.max(1, cardHeight);
    const matTime = localFrame / Math.max(1, fps);
    const matCornerR = slot.cornerR > 0 ? slot.cornerR : 0;
    const isDeformedGeom = bent || curled || peeling || stickerRolling;

    if (frontMatId) {
      const def = getCardMaterialDef(frontMatId);
      const frontSide = customBackface ? THREE.FrontSide : THREE.DoubleSide;
      if (!slot.frontMatMesh || slot.frontMatId !== frontMatId) {
        if (slot.frontMatMesh) {
          slot.frontMatMesh.material.dispose();
          slot.root.remove(slot.frontMatMesh);
        }
        const shaderMat = createCardShaderMaterial(frontMatId, frontSide);
        const geo = isDeformedGeom
          ? slot.front.geometry
          : def?.needsSubdivision
            ? getSubdividedCardGeometry()
            : this.cardPlaneGeometry;
        slot.frontMatMesh = new THREE.Mesh(geo, shaderMat);
        slot.frontMatMesh.frustumCulled = false;
        slot.root.add(slot.frontMatMesh);
        slot.frontMatId = frontMatId;
      }
      const targetGeo = isDeformedGeom
        ? slot.front.geometry
        : def?.needsSubdivision
          ? getSubdividedCardGeometry()
          : this.cardPlaneGeometry;
      if (slot.frontMatMesh.geometry !== targetGeo) slot.frontMatMesh.geometry = targetGeo;
      slot.frontMatMesh.material.side = frontSide;
      slot.frontMatMesh.position.copy(slot.front.position);
      this.tmpMatTint.set(t.material?.tint || '#d8dde6');
      updateCardShaderUniforms(slot.frontMatMesh.material, {
        map: slot.front.material.map,
        useMap: true,
        time: matTime,
        opacity: alpha,
        dim: t.dim ?? 0,
        intensity: clamp(t.material?.intensity ?? 0.75, 0, 1),
        scale: clamp(t.material?.scale ?? 0.5, 0, 1),
        tint: this.tmpMatTint,
        cornerRadius: matCornerR,
        aspect: cardAspect,
        isBackface: false,
      });
      // Update liquid-glass material uniforms if applicable
      if (frontMatId === 'liquid-glass' && slot.frontMatMesh.material) {
        const mat = t.material as any;
        updateLiquidGlassUniforms(slot.frontMatMesh.material, {
          map: slot.front.material.map,
          useMap: true,
          time: matTime,
          opacity: alpha,
          dim: t.dim ?? 0,
          intensity: clamp(t.material?.intensity ?? 0.75, 0, 1),
          scale: clamp(t.material?.scale ?? 0.5, 0, 1),
          tint: this.tmpMatTint,
          cornerRadius: matCornerR,
          aspect: cardAspect,
          isBackface: false,
          // Liquid glass specific parameters from material
          glassWidth: Number(mat.glassWidth ?? 0.28),
          glassRefraction: Number(mat.glassRefraction ?? 0.62),
          glassDispersion: Number(mat.glassDispersion ?? 0.7),
          glassBulge: Number(mat.glassBulge ?? 0.4),
          glassSoft: Number(mat.glassSoft ?? 0.45),
          glassFeather: Number(mat.glassFeather ?? 0.0),
          glassHighlight: Number(mat.glassHighlight ?? 0.32),
          glassEdges: {
            top: Number(mat.glassEdges?.top ?? 1),
            bottom: Number(mat.glassEdges?.bottom ?? 1),
            left: Number(mat.glassEdges?.left ?? 1),
            right: Number(mat.glassEdges?.right ?? 1),
          },
          glassCurve: mat.glassCurve ?? 1,
        });
      }
      slot.frontMatMesh.visible = alpha > 0.001;
      slot.front.visible = false;
    } else {
      if (slot.frontMatMesh) slot.frontMatMesh.visible = false;
      slot.front.visible = true;
    }

    // A physical card is THREE transparent meshes — front at +T/2, body, back at
    // -T/2. They only stack correctly while the card writes depth, and depth
    // writing is gated on alpha > 0.995 just above. Below that the three blend in
    // whatever order the scene graph happens to give, and the card renders as
    // interleaved stripes of itself: the front image shredded by its own body.
    // Measured across the library, this hit 100% of Depth Stack's cards, 86-94%
    // of Helix 3D's and 67% of Parallax Totem's — every template that combines
    // thickness with a depth/back fade, which is all of them.
    //
    // So the solid is shown on exactly the cards that can sort it. A faded card
    // falls back to its single front plane, which is the honest degradation:
    // you cannot see the edge of a translucent card anyway.
    const solid = physical && alpha > 0.995;
    slot.body.position.set(-pivotX, pivotY, 0);
    slot.body.visible = solid;
    // A peeled reverse is the underside of the same sheet. Keep it flush with
    // the deformed front; the generic -0.02 plane offset is multiplied by the
    // card width on this path and visibly detached the colour as a second card.
    slot.back.position.set(
      -pivotX,
      pivotY,
      physical ? -0.501 : (bent || curled || peeling || stickerRolling) ? -0.0005 : -0.02,
    );
    if (backMatId) {
      const bDef = getCardMaterialDef(backMatId);
      if (!slot.backMatMesh || slot.backMatId !== backMatId) {
        if (slot.backMatMesh) {
          slot.backMatMesh.material.dispose();
          slot.root.remove(slot.backMatMesh);
        }
        const backMat = createCardShaderMaterial(backMatId, THREE.BackSide);
        const bGeo = isDeformedGeom
          ? slot.back.geometry
          : bDef?.needsSubdivision
            ? getSubdividedCardGeometry()
            : this.cardPlaneGeometry;
        slot.backMatMesh = new THREE.Mesh(bGeo, backMat);
        slot.backMatMesh.frustumCulled = false;
        slot.root.add(slot.backMatMesh);
        slot.backMatId = backMatId;
      }
      const bTargetGeo = isDeformedGeom
        ? slot.back.geometry
        : bDef?.needsSubdivision
          ? getSubdividedCardGeometry()
          : this.cardPlaneGeometry;
      if (slot.backMatMesh.geometry !== bTargetGeo) slot.backMatMesh.geometry = bTargetGeo;
      slot.backMatMesh.position.copy(slot.back.position);
      this.tmpMatTint.set(t.backfaceMaterial?.tint || '#d8dde6');
      updateCardShaderUniforms(slot.backMatMesh.material, {
        map: null,
        useMap: false,
        time: matTime,
        opacity: alpha,
        dim: t.dim ?? 0,
        intensity: clamp(t.backfaceMaterial?.intensity ?? 0.85, 0, 1),
        scale: clamp(t.backfaceMaterial?.scale ?? 0.5, 0, 1),
        tint: this.tmpMatTint,
        cornerRadius: matCornerR,
        aspect: cardAspect,
        isBackface: true,
      });
      // Update liquid-glass material uniforms for back face if applicable
      if (backMatId === 'liquid-glass' && slot.backMatMesh.material) {
        const bmat = t.backfaceMaterial as any;
        updateLiquidGlassUniforms(slot.backMatMesh.material, {
          map: null,
          useMap: false,
          time: matTime,
          opacity: alpha,
          dim: t.dim ?? 0,
          intensity: clamp(t.backfaceMaterial?.intensity ?? 0.85, 0, 1),
          scale: clamp(t.backfaceMaterial?.scale ?? 0.5, 0, 1),
          tint: this.tmpMatTint,
          cornerRadius: matCornerR,
          aspect: cardAspect,
          isBackface: true,
          // Liquid glass specific parameters from backface material
          glassWidth: Number(bmat.glassWidth ?? 0.28),
          glassRefraction: Number(bmat.glassRefraction ?? 0.62),
          glassDispersion: Number(bmat.glassDispersion ?? 0.7),
          glassBulge: Number(bmat.glassBulge ?? 0.4),
          glassSoft: Number(bmat.glassSoft ?? 0.45),
          glassFeather: Number(bmat.glassFeather ?? 0.0),
          glassHighlight: Number(bmat.glassHighlight ?? 0.32),
          glassEdges: {
            top: Number(bmat.glassEdges?.top ?? 1),
            bottom: Number(bmat.glassEdges?.bottom ?? 1),
            left: Number(bmat.glassEdges?.left ?? 1),
            right: Number(bmat.glassEdges?.right ?? 1),
          },
          glassCurve: bmat.glassCurve ?? 1,
        });
      }
      slot.backMatMesh.visible = solid || alpha > 0.001;
      slot.back.visible = false;
    } else {
      if (slot.backMatMesh) slot.backMatMesh.visible = false;
      slot.back.visible = solid || (customBackfaceColor && alpha > 0.001);
      if (customBackfaceColor) slot.back.material.color.set(t.backfaceColor!);
    }
    slot.body.material.opacity = alpha;
    slot.back.material.opacity = alpha;
    slot.back.material.depthWrite = alpha > 0.995;
    slot.body.castShadow = slot.body.receiveShadow = shadow;
    slot.back.castShadow = slot.back.receiveShadow = shadow;
    slot.root.visible = alpha > 0.001 && t.scale > 0.0001;
  }

  private updateTrackState(track: MotionTrack, rt: TrackRT3D, frame: number, sceneTotal: number, s: SceneState) {
    const time = resolveTrackTime(track, frame, sceneTotal);
    rt.active = time.active;
    rt.group.visible = time.active;
    if (!time.active || track.kind === 'adjustment') return;
    const template = getTemplate(track.templateId);
    const count = rt.slots.length;
    const ease = resolveEasing(track.easing);
    const easedPhase = (phase: number) => {
      const base = Math.floor(phase);
      return base + ease(phase - base);
    };
    const trackDurationSec = time.localTotal / Math.max(1, s.fps);
    const trackLinearSec = (time.linearFrame ?? 0) / Math.max(1, s.fps);
    const lifecycle = buildTransformLifecycle(trackLinearSec, trackDurationSec, track.entrance, track.exit);
    const ctx = {
      fps: s.fps, width: s.width, height: s.height,
      duration: trackDurationSec,
      totalFrames: time.localTotal,
      linearProgress: time.linearProgress ?? 0,
      lifecycle,
      ease, easedPhase,
      // The Box and other geometry-aware templates need the exact dimensions
      // that the renderer gives each cropped card. Without this, changing Card
      // shape updates the mesh but leaves the path geometry at its default.
      cardAspect: cardAspectFor(template.meta, s.width, s.height, s.cardShape),
    };

    const kfState = resolveTrackKeyframeState(track, frame, sceneTotal);

    rt.group.position.set(kfState.transform.x, -kfState.transform.y, 0);
    rt.group.scale.setScalar(kfState.transform.scale);
    const orbitX = (track.dynamics?.orbitX ?? 0) * trackLinearSec * 0.6;
    const orbitY = (track.dynamics?.orbitY ?? 0) * trackLinearSec * 0.6;
    const orbitZ = (track.dynamics?.orbitZ ?? 0) * trackLinearSec * 0.6;
    rt.group.rotation.set(orbitX, orbitY, -(kfState.transform.rotation * Math.PI) / 180 + orbitZ);
    const layerAlpha = clamp(kfState.opacity, 0, 1) * time.envelope;
    rt.opacity = layerAlpha;
    rt.blend = track.blend;

    const morph = resolveMorphWindow(track, frame, sceneTotal);
    const targetTrack = morph ? s.tracks.find((tr) => tr.id === morph.targetTrackId) : undefined;
    const targetTemplate = targetTrack && targetTrack.kind !== 'text' && targetTrack.kind !== 'adjustment'
      ? getTemplate(targetTrack.templateId)
      : null;
    const targetEase = targetTrack ? resolveEasing(targetTrack.easing) : ease;
    const targetLen = targetTrack
      ? Math.max(1, Math.min(sceneTotal, Math.round(targetTrack.outFrame)) - Math.max(0, Math.round(targetTrack.inFrame)))
      : 1;
    const targetCtx = targetTemplate && targetTrack
      ? {
          fps: s.fps,
          width: s.width,
          height: s.height,
          duration: targetLen / Math.max(1, s.fps),
          totalFrames: targetLen,
          linearProgress: 0,
          lifecycle: buildTransformLifecycle(0, targetLen / Math.max(1, s.fps), targetTrack.entrance, targetTrack.exit),
          ease: targetEase,
          easedPhase: (phase: number) => Math.floor(phase) + targetEase(phase - Math.floor(phase)),
          cardAspect: cardAspectFor(targetTemplate.meta, s.width, s.height, s.cardShape),
        }
      : null;

    const repeat = template.meta.repeatAssets === true;
    const pool = trackAssetIndices(track, s.assets).map((idx) => s.assets[idx]).filter(Boolean);

    for (let i = 0; i < count; i++) {
      const slot = rt.slots[i];
      let asset = pool[assetIndexForSlot(i, pool.length, repeat)];
      if (!asset && pool.length > 0) asset = pool[i % pool.length];
      slot.assetId = asset?.id ?? `slot_${track.id}_${i}`;
      slot.assetName = asset?.name ?? `Media ${String(i + 1).padStart(2, '0')}`;
      slot.assetUrl = asset?.url;

      const cardOverrides = resolveCardOverrides(asset, slot.texW / Math.max(1, slot.texH));
      const cardScaleMultiplier = cardOverrides.scale / 100;
      const cardOpacity = asset?.opacity !== undefined ? clamp(asset.opacity / 100, 0, 1) : 1;
      const cardCorner = asset?.cornerRadius !== undefined ? asset.cornerRadius : Number(kfState.values.cornerRadius ?? track.values.cornerRadius ?? 0);
      const cardBlend = asset?.blendMode && asset.blendMode !== 'normal' ? asset.blendMode : 'normal';

      const norm = SPRITE_BASE / Math.max(slot.texW, slot.texH);
      this.applyCorner(slot, cardCorner);

      // Card-level blend mode
      if (cardBlend === 'add' || cardBlend === 'linear-dodge') {
        slot.front.material.blending = THREE.AdditiveBlending;
        slot.front.material.depthWrite = false;
      } else if (cardBlend === 'multiply') {
        slot.front.material.blending = THREE.MultiplyBlending;
        slot.front.material.depthWrite = false;
      } else if (cardBlend === 'subtract') {
        slot.front.material.blending = THREE.SubtractiveBlending;
        slot.front.material.depthWrite = false;
      } else {
        slot.front.material.blending = THREE.NormalBlending;
        slot.front.material.depthWrite = true;
      }

      if (template.transform3d || (morph && targetTemplate)) {
        const rawT: LayerTransform3D | null = template.transform3d
          ? template.transform3d(time.localFrame, i, count, kfState.values, ctx)
          : (() => {
              const p2 = template.transform(time.localFrame, i, count, kfState.values, ctx);
              return { x: p2.x, y: p2.y, z: p2.depth ?? 0, scale: p2.scale, alpha: p2.alpha, rotationZ: -p2.rotation, dim: p2.dim, pivot: p2.pivot ? { x: p2.pivot.x, y: p2.pivot.y, z: 0 } : undefined };
            })();
        if (!rawT) {
          slot.root.visible = false;
          continue;
        }
        let modifiedT: LayerTransform3D = {
          ...rawT,
          scale: rawT.scale * cardScaleMultiplier,
          alpha: rawT.alpha * cardOpacity,
        };
        if (morph && targetTemplate && targetTrack && targetCtx) {
          const targetCount = layerCountFor(targetTrack.templateId, targetTrack.values, {
            width: s.width,
            height: s.height,
            cardAspect: targetCtx.cardAspect,
          });
          const targetIdx = targetCount > 0 ? i % targetCount : i;
          const targetRaw: LayerTransform3D = targetTemplate.transform3d
            ? targetTemplate.transform3d(0, targetIdx, targetCount, targetTrack.values, targetCtx)
            : (() => {
                const p2 = targetTemplate.transform(0, targetIdx, targetCount, targetTrack.values, targetCtx);
                return { x: p2.x, y: p2.y, z: p2.depth ?? 0, scale: p2.scale, scaleX: p2.scaleX, scaleY: p2.scaleY, alpha: p2.alpha, rotationZ: -p2.rotation, dim: p2.dim, pivot: p2.pivot ? { x: p2.pivot.x, y: p2.pivot.y, z: 0 } : undefined };
              })();
          const targetScaled: LayerTransform3D = {
            ...targetRaw,
            scale: targetRaw.scale * cardScaleMultiplier,
            alpha: targetRaw.alpha * cardOpacity,
          };
          modifiedT = morphPose3D(modifiedT, targetScaled, i, count, morph.progress, morph.spec);
        }
        let vel: { dx: number; dy: number; dz: number } | undefined;
        if (track.dynamics?.velocityBend) {
          const dtF = 0.2;
          const pPrev = template.transform3d
            ? template.transform3d(Math.max(0, time.localFrame - dtF), i, count, kfState.values, ctx)
            : (() => { const p = template.transform(Math.max(0, time.localFrame - dtF), i, count, kfState.values, ctx); return { x: p.x, y: p.y, z: p.depth ?? 0 }; })();
          const pNext = template.transform3d
            ? template.transform3d(time.localFrame + dtF, i, count, kfState.values, ctx)
            : (() => { const p = template.transform(time.localFrame + dtF, i, count, kfState.values, ctx); return { x: p.x, y: p.y, z: p.depth ?? 0 }; })();
          vel = { dx: pNext.x - pPrev.x, dy: pNext.y - pPrev.y, dz: pNext.z - pPrev.z };
        }
        modifiedT = applySecondaryDynamics3D(modifiedT, i, trackLinearSec, track.dynamics, vel);
        // Universal Entrance and Exit Animations
        if (track.entrance && track.entrance.preset !== 'none') {
          modifiedT = applyEntrance3D(modifiedT, track.entrance, i, count, trackLinearSec, trackDurationSec);
        }
        if (track.exit && track.exit.preset !== 'none') {
          modifiedT = applyExit3D(modifiedT, track.exit, i, count, trackLinearSec, trackDurationSec);
        }
        if (kfState.values.displacementMode === 'organic') {
          const tSec = trackLinearSec;
          const seed = i * 1.731;
          modifiedT.x += Math.sin(tSec * 1.15 + seed) * 14 + Math.cos(tSec * 0.65 + seed * 2.1) * 8;
          modifiedT.y += Math.cos(tSec * 0.95 + seed * 1.3) * 14 + Math.sin(tSec * 0.55 + seed * 1.7) * 8;
          modifiedT.z += Math.sin(tSec * 0.8 + seed * 2.4) * 18;
          modifiedT.rotationX = (modifiedT.rotationX ?? 0) + Math.sin(tSec * 0.7 + seed) * 0.045;
          modifiedT.rotationY = (modifiedT.rotationY ?? 0) + Math.cos(tSec * 0.85 + seed * 1.4) * 0.045;
          modifiedT.rotationZ = (modifiedT.rotationZ ?? 0) + Math.sin(tSec * 0.6 + seed * 0.9) * 0.035;
        }
        if (modifiedT.shadowStrength === undefined && kfState.values.shadow === 'on') {
          modifiedT.shadowStrength = 1;
        }
        // Optional modular card surface material (zero overhead when 'none'/unset)
        const cmId = kfState.values.cardMaterial;
        if (!modifiedT.material && isCardMaterialId(cmId) && cmId !== 'none') {
          modifiedT.material = {
            id: cmId,
            intensity: clamp(Number(kfState.values.cardMaterialIntensity ?? 75) / 100, 0, 1),
            scale: clamp(Number(kfState.values.cardMaterialScale ?? 50) / 100, 0, 1),
            // Liquid glass parameters
            glassWidth: Number(kfState.values.glassWidth ?? 0.28),
            glassRefraction: Number(kfState.values.glassRefraction ?? 0.62),
            glassDispersion: Number(kfState.values.glassDispersion ?? 0.7),
            glassBulge: Number(kfState.values.glassBulge ?? 0.4),
            glassSoft: Number(kfState.values.glassSoft ?? 0.45),
            glassFeather: Number(kfState.values.glassFeather ?? 0.0),
            glassHighlight: Number(kfState.values.glassHighlight ?? 0.32),
            glassEdges: {
              top: Number(kfState.values.glassTop ?? 1),
              bottom: Number(kfState.values.glassBottom ?? 1),
              left: Number(kfState.values.glassLeft ?? 1),
              right: Number(kfState.values.glassRight ?? 1),
            },
            glassCurve: (() => {
              const curve = String(kfState.values.glassCurve ?? 'lens');
              return curve === 'panel' ? 0 : curve === 'lens' ? 1 : 2;
            })(),
          };
        }
        // Optional universal back-face mode (Color | Image | Material)
        if (!modifiedT.backfaceMaterial && !modifiedT.backfaceColor) {
          if (kfState.values.backSide === 'material') {
            const bmId = kfState.values.backMaterial;
            if (isCardMaterialId(bmId) && bmId !== 'none') {
              modifiedT.backfaceMaterial = {
                id: bmId,
                intensity: clamp(Number(kfState.values.backMaterialIntensity ?? 85) / 100, 0, 1),
                scale: 0.5,
                tint: String(kfState.values.backColor || '#d8dde6'),
                // Liquid glass parameters for back face
                glassWidth: Number(kfState.values.glassWidth ?? 0.28),
                glassRefraction: Number(kfState.values.glassRefraction ?? 0.62),
                glassDispersion: Number(kfState.values.glassDispersion ?? 0.7),
                glassBulge: Number(kfState.values.glassBulge ?? 0.4),
                glassSoft: Number(kfState.values.glassSoft ?? 0.45),
                glassFeather: Number(kfState.values.glassFeather ?? 0.0),
                glassHighlight: Number(kfState.values.glassHighlight ?? 0.32),
                glassEdges: {
                  top: Number(kfState.values.glassTop ?? 1),
                  bottom: Number(kfState.values.glassBottom ?? 1),
                  left: Number(kfState.values.glassLeft ?? 1),
                  right: Number(kfState.values.glassRight ?? 1),
                },
                glassCurve: (() => {
                  const curve = String(kfState.values.glassCurve ?? 'lens');
                  return curve === 'panel' ? 0 : curve === 'lens' ? 1 : 2;
                })(),
              };
            }
          } else if (kfState.values.backSide === 'color' && typeof kfState.values.backColor === 'string') {
            modifiedT.backfaceColor = kfState.values.backColor;
          }
        }
        modifiedT.x += cardOverrides.offsetX;
        modifiedT.y += cardOverrides.offsetY;
        modifiedT.rotationZ = (modifiedT.rotationZ ?? 0) - (cardOverrides.rotation * Math.PI) / 180;
        if (i === 0) rt.paperShadow = undefined;
        if (modifiedT.paper?.shadow?.enabled) {
          rt.paperShadow = modifiedT.paper.shadow;
        }
        this.applyPhysicalPose(slot, modifiedT, norm, time.localFrame, time.localTotal, s.fps, s.background?.color, i);
        slot.root.scale.x *= cardOverrides.scaleX;
        slot.root.scale.y *= cardOverrides.scaleY;
      } else {
        if (slot.unwovenMesh) slot.unwovenMesh.visible = false;
        if (slot.frontMatMesh) slot.frontMatMesh.visible = false;
        if (slot.backMatMesh) slot.backMatMesh.visible = false;
        if (slot.clothMesh) slot.clothMesh.visible = false;
        if (slot.paperMesh) slot.paperMesh.visible = false;
        slot.front.material.side = THREE.DoubleSide;
        const raw2dT = template.transform(time.localFrame, i, count, kfState.values, ctx);
        let t3d: LayerTransform3D = {
          x: raw2dT.x + cardOverrides.offsetX,
          y: raw2dT.y + cardOverrides.offsetY,
          z: raw2dT.depth ?? 0,
          scale: raw2dT.scale * cardScaleMultiplier,
          alpha: raw2dT.alpha * cardOpacity,
          rotationZ: -raw2dT.rotation - (cardOverrides.rotation * Math.PI) / 180,
          pivot: raw2dT.pivot ? { x: raw2dT.pivot.x, y: raw2dT.pivot.y, z: 0 } : undefined,
        };
        if (track.entrance && track.entrance.preset !== 'none') {
          t3d = applyEntrance3D(t3d, track.entrance, i, count, trackLinearSec, trackDurationSec);
        }
        if (track.exit && track.exit.preset !== 'none') {
          t3d = applyExit3D(t3d, track.exit, i, count, trackLinearSec, trackDurationSec);
        }
        const finalAlpha = t3d.alpha;
        slot.front.geometry = this.cardPlaneGeometry;
        const pX = t3d.pivot?.x ?? 0;
        const pY = t3d.pivot?.y ?? 0;
        const w = slot.texW * norm * t3d.scale * (raw2dT.scaleX ?? 1);
        const h = slot.texH * norm * t3d.scale * (raw2dT.scaleY ?? 1);
        slot.root.position.set(t3d.x + pX * w, -(t3d.y - pY * h), t3d.z);
        slot.root.rotation.set(t3d.rotationX ?? 0, t3d.rotationY ?? 0, t3d.rotationZ ?? -raw2dT.rotation);
        slot.root.scale.set(w * cardOverrides.scaleX, h * cardOverrides.scaleY, 1);
        slot.front.position.set(-pX, pY, 0);
        slot.front.material.opacity = finalAlpha;
        slot.front.material.depthWrite = false;
        slot.front.material.color.setRGB(0, 0, 0);
        slot.front.material.emissiveIntensity = 1;
        slot.front.castShadow = false;
        slot.front.receiveShadow = false;
        slot.body.visible = false;
        slot.back.visible = false;
        slot.root.visible = finalAlpha > 0.001 && t3d.scale > 0.0001;
      }

      if (s.captions?.enabled) {
        let asset = pool[assetIndexForSlot(i, pool.length, repeat)];
        if (!asset && pool.length > 0) asset = pool[i % pool.length];
        const assetName = asset?.name ?? `Media ${String(i + 1).padStart(2, '0')}`;
        this.syncSlot3DCaption(slot, assetName, s.captions, norm, rt.opacity);
      } else if (slot.captionMesh) {
        slot.captionMesh.visible = false;
      }
    }

    this.syncCenterpiece(track, rt, kfState.values, s, time);

    rt.group.updateMatrixWorld(true);
    let camPose = template.camera?.(kfState.values, ctx);
    let camPerspective = Number(kfState.values.perspective ?? track.values.perspective ?? 100);
    if (morph && targetTemplate && targetTrack && targetCtx) {
      const targetCam = targetTemplate.camera?.(targetTrack.values, targetCtx);
      const targetPersp = Number(targetTrack.values.perspective ?? 100);
      const uCam = morphEase(morph.progress, morph.spec.easing);
      camPerspective = lerp(camPerspective, targetPersp, uCam);
      if (camPose || targetCam) {
        const a = camPose ?? {};
        const b = targetCam ?? {};
        const defaultFov = lerp(15, 95, clamp(camPerspective, 0, 200) / 200);
        camPose = {
          fov: lerp(a.fov ?? defaultFov, b.fov ?? defaultFov, uCam),
          distance: lerp(a.distance ?? 1, b.distance ?? 1, uCam),
          ...(a.position || b.position ? {
            position: {
              x: lerp(a.position?.x ?? 0, b.position?.x ?? 0, uCam),
              y: lerp(a.position?.y ?? 0, b.position?.y ?? 0, uCam),
              z: lerp(a.position?.z ?? 0, b.position?.z ?? 0, uCam),
            },
          } : {}),
          ...(a.target || b.target ? {
            target: {
              x: lerp(a.target?.x ?? 0, b.target?.x ?? 0, uCam),
              y: lerp(a.target?.y ?? 0, b.target?.y ?? 0, uCam),
              z: lerp(a.target?.z ?? 0, b.target?.z ?? 0, uCam),
            },
          } : {}),
        };
      }
    }
    this.updateTrackCamera(
      rt.camera,
      camPerspective,
      camPose,
      kfState.values,
      time.localFrame,
      time.localTotal,
      rt.slots,
      s
    );
  }

  private disposeCenterpiece(rt: TrackRT3D) {
    disposeCenterpieceTrack(rt);
  }

  private syncCenterpiece(
    _track: MotionTrack,
    rt: TrackRT3D,
    values: Record<string, any>,
    s: SceneState,
    time: { active: boolean; localFrame: number; localTotal: number }
  ) {
    syncCenterpieceTrack(rt, values, s, time, () => !this.destroyed && this.ready, this.onDirty);
  }

  private disposeTextTrack(rt: TrackRT3D) {
    if (rt.textMesh) {
      rt.group.remove(rt.textMesh);
      rt.textMesh.material.dispose();
      rt.textMesh = undefined;
    }
    if (rt.textTexture) {
      rt.textTexture.dispose();
      rt.textTexture = undefined;
    }
    rt.textCanvas = undefined;
    rt.textSig = undefined;
    rt.kineticUnits = undefined;
    rt.kineticTextBounds = undefined;
  }

  private syncImageTrack(track: MotionTrack, rt: TrackRT3D, s: SceneState) {
    const url = track.imageUrl ?? '';
    const corner = track.cornerRadius ?? 0;
    const fit = track.imageFit ?? 'contain';
    const sig = `img|${url}|${fit}|${corner}`;
    if (!rt.textMesh) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.PlaneGeometry(1, 1);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      rt.group.add(mesh);
      rt.textMesh = mesh;
      rt.textCanvas = canvas;
      rt.textTexture = tex;
      rt.textContentBounds = { width: 480, height: 480 };
    }
    if (rt.textSig === sig) return;
    rt.textSig = sig;
    const canvas = rt.textCanvas!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!url) {
      canvas.width = 480;
      canvas.height = 480;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, 480, 480);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 476, 476);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '600 28px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Image', 240, 240);
      rt.textContentBounds = { width: 480, height: 480 };
      rt.textTexture!.needsUpdate = true;
      return;
    }
    loadImage(url).then((img) => {
      if (!img || !this.ready || rt.textSig !== sig || !rt.textCanvas || !rt.textTexture) return;
      const boxW = fit === 'fill' || fit === 'fit' ? s.width : Math.min(s.width * 0.7, 560);
      const boxH = fit === 'fill' || fit === 'fit' ? s.height : Math.min(s.height * 0.7, 560);
      let w = boxW;
      let h = boxH;
      if (fit === 'contain') {
        const sc = Math.min(boxW / Math.max(1, img.width), boxH / Math.max(1, img.height));
        w = Math.max(2, Math.round(img.width * sc));
        h = Math.max(2, Math.round(img.height * sc));
      } else if (fit === 'fit') {
        const sc = Math.max(s.width / Math.max(1, img.width), s.height / Math.max(1, img.height));
        w = Math.max(2, Math.round(img.width * sc));
        h = Math.max(2, Math.round(img.height * sc));
      }
      rt.textCanvas.width = w;
      rt.textCanvas.height = h;
      const g = rt.textCanvas.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, w, h);
      const r = (corner / 100) * Math.min(w, h);
      if (r > 0.5) {
        g.save();
        g.beginPath();
        g.roundRect(0, 0, w, h, r);
        g.clip();
        g.drawImage(img, 0, 0, w, h);
        g.restore();
      } else {
        g.drawImage(img, 0, 0, w, h);
      }
      rt.textContentBounds = { width: w, height: h };
      rt.textTexture.needsUpdate = true;
      this.onDirty?.();
    }).catch(() => {});
  }

  private updateImageTrackState(track: MotionTrack, rt: TrackRT3D, frame: number, sceneTotal: number, s: SceneState) {
    const time = resolveTrackTime(track, frame, sceneTotal);
    rt.active = time.active;
    rt.group.visible = time.active;
    if (!time.active || !rt.textMesh) return;
    const kfState = resolveTrackKeyframeState(track, frame, sceneTotal);
    const corner = kfState.cornerRadius ?? track.cornerRadius ?? 0;
    if (Math.abs(corner - (track.cornerRadius ?? 0)) > 0.5) {
      this.syncImageTrack({ ...track, cornerRadius: corner }, rt, s);
    }
    const layerAlpha = clamp(kfState.opacity, 0, 1) * time.envelope;
    const trackDurationSec = time.localTotal / Math.max(1, s.fps);
    const trackLinearSec = (time.linearFrame ?? 0) / Math.max(1, s.fps);
    let t3d: LayerTransform3D = {
      x: kfState.transform.x,
      y: kfState.transform.y,
      z: 0,
      scale: kfState.transform.scale,
      alpha: layerAlpha,
      rotationX: 0,
      rotationY: 0,
      rotationZ: -(kfState.transform.rotation * Math.PI) / 180,
    };
    if (track.entrance && track.entrance.preset !== 'none') {
      t3d = applyEntrance3D(t3d, track.entrance, 0, 1, trackLinearSec, trackDurationSec);
    }
    if (track.exit && track.exit.preset !== 'none') {
      t3d = applyExit3D(t3d, track.exit, 0, 1, trackLinearSec, trackDurationSec);
    }
    rt.opacity = t3d.alpha;
    rt.blend = track.blend;
    rt.group.position.set(t3d.x, -t3d.y, t3d.z);
    rt.group.scale.setScalar(t3d.scale);
    rt.group.rotation.set(t3d.rotationX ?? 0, t3d.rotationY ?? 0, t3d.rotationZ ?? 0);
    const bounds = rt.textContentBounds ?? { width: 480, height: 480 };
    rt.textMesh.scale.set(bounds.width, bounds.height, 1);
    const mat = rt.textMesh.material as THREE.MeshBasicMaterial;
    mat.opacity = 1;
    rt.textMesh.visible = t3d.alpha > 0.001;
  }

  private syncTextTrack(track: MotionTrack, rt: TrackRT3D, _s: SceneState) {
    if (!rt.textCanvas) {
      rt.textCanvas = document.createElement('canvas');
      rt.textTexture = new THREE.CanvasTexture(rt.textCanvas);
      rt.textTexture.colorSpace = THREE.SRGBColorSpace;
      rt.textTexture.minFilter = THREE.LinearFilter;
      rt.textTexture.magFilter = THREE.LinearFilter;
      rt.textTexture.generateMipmaps = false;
    }
    if (!rt.textMesh && rt.textTexture) {
      const mat = new THREE.MeshBasicMaterial({
        map: rt.textTexture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      rt.textMesh = new THREE.Mesh(this.cardPlaneGeometry, mat);
      rt.group.add(rt.textMesh);
    }
  }

  private syncSelectionOverlay(s: SceneState) {
    if (this.isExporting) {
      if (this.selectionLine) this.selectionLine.visible = false;
      if (this.selectionHandles) this.selectionHandles.visible = false;
      return;
    }
    const activeTrack = s.tracks.find((track) => track.id === s.activeTrackId);
    const id = activeTrack?.kind === 'text' ? `text_${activeTrack.id}` : s.selectedCardId;
    const textTrack = id?.startsWith('text_') ? s.tracks.find((track) => `text_${track.id}` === id) : undefined;
    let points: THREE.Vector3[] | null = null;
    if (textTrack) {
      const rt = this.trackRTs.get(textTrack.id);
      const bounds = rt?.textContentBounds;
      if (rt?.active && rt.textMesh?.visible && bounds) {
        const cx = rt.group.position.x, cy = rt.group.position.y;
        const w = bounds.width * rt.group.scale.x, h = bounds.height * rt.group.scale.y;
        const angle = rt.group.rotation.z, c = Math.cos(angle), sn = Math.sin(angle);
        points = [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([x,y]) => new THREE.Vector3(cx + x*c - y*sn, cy + x*sn + y*c, -1));
      }
    } else if (id) {
      for (const track of s.tracks) {
        const rt = this.trackRTs.get(track.id);
        if (!rt?.active || track.kind === 'text') continue;
        const slot = rt.slots.find((candidate, index) => candidate.assetId === id || `slot_${track.id}_${index}` === id);
        if (!slot?.root.visible) continue;
        slot.root.updateMatrixWorld(true);
        rt.camera.updateMatrixWorld(true);
        points = [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y]) => {
          const p = slot.front.localToWorld(new THREE.Vector3(x,y,0)).project(rt.camera);
          return new THREE.Vector3(p.x * this.width / 2, p.y * this.height / 2, -1);
        });
        break;
      }
    }
    if (!points) {
      if (this.selectionLine) this.selectionLine.visible = false;
      if (this.selectionHandles) this.selectionHandles.visible = false;
      return;
    }
    if (!this.selectionLine) {
      this.selectionLine = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x00e5ff, depthTest: false, transparent: true, opacity: 0.95 }));
      this.selectionLine.renderOrder = 1000;
      this.hud.add(this.selectionLine);
    }
    if (!this.selectionHandles) {
      this.selectionHandles = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, size: 8, sizeAttenuation: false, depthTest: false }));
      this.selectionHandles.renderOrder = 1001;
      this.hud.add(this.selectionHandles);
    }
    this.selectionLine.geometry.setFromPoints(points);
    this.selectionHandles.geometry.setFromPoints(points);
    this.selectionLine.visible = this.selectionHandles.visible = true;
  }

  private updateTextTrackState(track: MotionTrack, rt: TrackRT3D, frame: number, sceneTotal: number, s: SceneState) {
    const time = resolveTrackTime(track, frame, sceneTotal);
    rt.active = time.active;
    rt.group.visible = time.active;
    if (!time.active || track.kind === 'adjustment') return;

    const kfState = resolveTrackKeyframeState(track, frame, sceneTotal);

    this.updateTrackCamera(rt.camera, 100);
    rt.group.position.set(kfState.transform.x, -kfState.transform.y, 0);
    rt.group.scale.setScalar(kfState.transform.scale);
    rt.group.rotation.set(0, 0, -(kfState.transform.rotation * Math.PI) / 180);
    const layerAlpha = clamp(kfState.opacity, 0, 1) * time.envelope;
    rt.opacity = layerAlpha;
    rt.blend = track.blend;

    const kinetic = track.kinetic ?? DEFAULT_KINETIC_SETTINGS;
    const mode = kinetic.mode ?? 'none';
    const fontWeightMap: Record<string, string> = {
      Light: '300',
      Regular: '400',
      Medium: '500',
      Bold: '700',
    };
    const fontWeight = fontWeightMap[track.style ?? 'Bold'] ?? '700';
    const fontFamily = track.font ? (track.font.includes(' ') && !track.font.includes('"') ? `"${track.font}", sans-serif` : `${track.font}, sans-serif`) : 'Inter, sans-serif';
    const colorHex = '#' + (kfState.color || track.color || 'ffffff').replace(/^#/, '');
    const fontSize = kfState.fontSize ?? track.fontSize ?? 48;
    const lineHeightPct = kfState.lineHeight ?? track.lineHeight ?? 120;
    const lineHeightPx = Math.round(fontSize * (lineHeightPct / 100));
    const letterSpacingPx = kfState.letterSpacing ?? track.letterSpacing ?? 0;
    const align = track.align ?? 'center';

    if (!rt.textCanvas) {
      rt.textCanvas = document.createElement('canvas');
      rt.textTexture = new THREE.CanvasTexture(rt.textCanvas);
      rt.textTexture.colorSpace = THREE.SRGBColorSpace;
      rt.textTexture.minFilter = THREE.LinearFilter;
      rt.textTexture.magFilter = THREE.LinearFilter;
      rt.textTexture.generateMipmaps = false;
    }

    if (!rt.textMesh && rt.textTexture) {
      const mat = new THREE.MeshBasicMaterial({
        map: rt.textTexture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      rt.textMesh = new THREE.Mesh(this.cardPlaneGeometry, mat);
      rt.group.add(rt.textMesh);
    }

    if (mode === 'none') {
      const textStr = track.text ?? 'Heading';
      const staticSig = `${textStr}|${track.font}|${track.style}|${fontSize}|${lineHeightPct}|${letterSpacingPx}|${align}|${colorHex}`;
      if (rt.textSig !== staticSig) {
        rt.textSig = staticSig;
        const lines = textStr.split('\n');
        const ctx = rt.textCanvas.getContext('2d');
        if (ctx) {
          ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
          if ('letterSpacing' in ctx) (ctx as any).letterSpacing = `${letterSpacingPx}px`;
          const lineWidths = lines.map((l) => ctx.measureText(l).width);
          const textW = Math.max(1, ...lineWidths);
          const textH = Math.max(1, lines.length * lineHeightPx);
          const pad = Math.max(40, Math.round(fontSize));
          const dpr = 2;
          const quadW = textW + pad * 2;
          const quadH = textH + pad * 2;
          rt.textCanvas.width = Math.ceil(quadW * dpr);
          rt.textCanvas.height = Math.ceil(quadH * dpr);

          ctx.clearRect(0, 0, rt.textCanvas.width, rt.textCanvas.height);
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.translate(quadW / 2, quadH / 2);
          ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
          if ('letterSpacing' in ctx) (ctx as any).letterSpacing = `${letterSpacingPx}px`;
          ctx.fillStyle = colorHex;
          ctx.textBaseline = 'middle';

          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            let lineX = 0;
            if (align === 'left') {
              ctx.textAlign = 'left';
              lineX = -textW / 2;
            } else if (align === 'right') {
              ctx.textAlign = 'right';
              lineX = textW / 2;
            } else {
              ctx.textAlign = 'center';
              lineX = 0;
            }
            const lineY = -textH / 2 + (i + 0.5) * lineHeightPx;
            ctx.fillText(line, lineX, lineY);
          }
          ctx.restore();
          rt.textTexture!.needsUpdate = true;
          rt.kineticTextBounds = { width: quadW, height: quadH };
          rt.textContentBounds = { width: textW, height: textH };
          if (rt.textMesh) {
            rt.textMesh.scale.set(quadW, quadH, 1);
            rt.textMesh.visible = true;
          }
        }
      }
    } else {
      const kineticOrder = kinetic.order ?? 'ltr';
      const kineticLayoutSig = `${track.text ?? 'Heading'}|${mode}|${kineticOrder}|${track.font ?? 'Inter'}|${track.style ?? 'Bold'}|${fontSize}|${lineHeightPct}|${letterSpacingPx}|${align}`;
      if (rt.textSig !== kineticLayoutSig || !rt.kineticUnits) {
        rt.textSig = kineticLayoutSig;
        const layout = layoutKineticUnits(
          track.text ?? 'Heading',
          mode,
          fontFamily,
          fontWeight,
          fontSize,
          lineHeightPx,
          align,
          kineticOrder,
          letterSpacingPx,
        );
        rt.kineticUnits = layout.units;
        rt.textContentBounds = { width: layout.width, height: layout.height };
        const pad = Math.max(60, Math.round(fontSize * 1.5));
        const quadW = layout.width + pad * 2;
        const quadH = layout.height + pad * 2;
        rt.kineticTextBounds = { width: quadW, height: quadH };
        const dpr = 2;
        rt.textCanvas.width = Math.ceil(quadW * dpr);
        rt.textCanvas.height = Math.ceil(quadH * dpr);
        if (rt.textMesh) {
          rt.textMesh.scale.set(quadW, quadH, 1);
          rt.textMesh.visible = true;
        }
      }

      const ctx = rt.textCanvas.getContext('2d');
      if (ctx && rt.kineticUnits && rt.kineticTextBounds) {
        const quadW = rt.kineticTextBounds.width;
        const quadH = rt.kineticTextBounds.height;
        const dpr = 2;
        ctx.clearRect(0, 0, rt.textCanvas.width, rt.textCanvas.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.translate(quadW / 2, quadH / 2);

        const delaySec = Math.max(0, kinetic.delay ?? 0);
        const localTime = Math.max(0, time.localFrame / Math.max(1, s.fps) - delaySec);
        const stagger = Math.max(0, kinetic.stagger ?? 0.04);
        const duration = Math.max(0.001, kinetic.duration ?? 0.5);
        const distance = kinetic.distance ?? 36;
        const easingFn = resolveEasing(kinetic.easing ?? { id: 'cubicOut' });
        const preset = kinetic.preset ?? 'fadeUp';

        ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
        if ('letterSpacing' in ctx) {
          (ctx as any).letterSpacing = `${letterSpacingPx}px`;
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (preset === 'splitReveal') {
          const revealRawP = clamp(localTime / duration, 0, 1);
          const revealP = easingFn(revealRawP);
          if (revealP < 1) {
            ctx.save();
            const boundsW = rt.textContentBounds?.width ?? (quadW - 80);
            const boundsH = rt.textContentBounds?.height ?? (quadH - 80);
            const maskW = (boundsW + 40) * revealP;
            const maskH = boundsH + 40;
            const maskX = -boundsW / 2 - 20;
            const maskY = -boundsH / 2 - 20;
            ctx.beginPath();
            ctx.rect(maskX, maskY, maskW, maskH);
            ctx.clip();
          }
          ctx.fillStyle = colorHex;
          for (const u of rt.kineticUnits) {
            ctx.fillText(u.text, u.restX, u.restY);
          }
          if (revealP < 1) {
            ctx.restore();
          }
        } else {
          const totalUnits = rt.kineticUnits.length;
          for (let i = 0; i < totalUnits; i++) {
            const u = rt.kineticUnits[i];
            const startTime = u.timingIndex * stagger;
            const rawProgress = (localTime - startTime) / duration;
            const p = easingFn(clamp(rawProgress, 0, 1));

            const character = sampleTextCharacter({
              preset,
              unit: u,
              index: i,
              totalUnits,
              rawProgress,
              localTime,
              fontSize,
              color: colorHex,
              accent: `#${String(kinetic.sweepColor || '00e5ff').replace(/^#/, '')}`,
              distance,
              easedProgress: p,
            });
            if (character) {
              const mod = applyKineticModifiers(
                {
                  x: character.x,
                  y: character.y,
                  alpha: character.alpha,
                  scaleX: character.scaleX,
                  scaleY: character.scaleY,
                  rotation: character.rotation,
                },
                {
                  index: i,
                  totalUnits,
                  easedP: p,
                  localTime,
                  fade: kinetic.fade,
                  tracking: kinetic.tracking,
                  skew: kinetic.skew,
                  waveAmp: kinetic.waveAmp,
                  waveSpeed: kinetic.waveSpeed,
                  loopMotion: kinetic.loopMotion,
                },
              );
              if (mod.alpha <= 0.001) continue;
              ctx.save();
              ctx.translate(mod.x, mod.y);
              if (mod.rotation) ctx.rotate(mod.rotation);
              if (mod.skewX) ctx.transform(1, 0, Math.tan(mod.skewX), 1, 0, 0);
              ctx.scale(mod.scaleX, mod.scaleY);
              ctx.globalAlpha = mod.alpha;
              ctx.fillStyle = character.color;
              if (character.blur > 0.05) ctx.filter = `blur(${character.blur.toFixed(1)}px)`;
              ctx.fillText(character.text, 0, 0);
              ctx.restore();
              continue;
            }

            let posX = u.restX;
            let posY = u.restY;
            let scale = 1;
            let scaleX: number | null = null;
            let scaleY: number | null = null;
            let rotRad = 0;
            let alpha = 1;
            let unitColor = colorHex;
            let unitText = u.text;
            let blurPx = 0;

            switch (preset) {
              case 'fadeUp':
                alpha = clamp(p, 0, 1);
                posY = u.restY + (1 - p) * distance;
                break;
              case 'fadeDown':
                alpha = clamp(p, 0, 1);
                posY = u.restY - (1 - p) * distance;
                break;
              case 'slideInLeft':
                alpha = clamp(p, 0, 1);
                posX = u.restX - (1 - p) * distance;
                break;
              case 'slideInRight':
                alpha = clamp(p, 0, 1);
                posX = u.restX + (1 - p) * distance;
                break;
              case 'wave': {
                const waveP = clamp(rawProgress, 0, 1);
                const waveOffset = localTime >= startTime && waveP < 1 ? Math.sin(waveP * Math.PI) * -16 : 0;
                posY = u.restY + waveOffset;
                break;
              }
              case 'stagger':
                alpha = clamp(p, 0, 1);
                scale = 0.8 + 0.2 * p;
                break;
              case 'popIn':
                alpha = clamp(p, 0, 1);
                scale = 1.4 - 0.4 * p;
                break;
              case 'bounceIn': {
                const overshootCurve = resolveEasing({ id: 'overshoot' });
                const pOvershoot = overshootCurve(clamp(rawProgress, 0, 1));
                alpha = rawProgress <= 0 ? 0 : clamp(rawProgress * 2, 0, 1);
                scale = 1.4 - 0.4 * pOvershoot;
                break;
              }
              case 'elastic': {
                const springCurve = resolveEasing({ id: 'spring' });
                const pSpring = springCurve(clamp(rawProgress, 0, 1));
                alpha = rawProgress <= 0 ? 0 : clamp(rawProgress * 3, 0, 1);
                scale = rawProgress <= 0 ? 0 : pSpring;
                break;
              }
              case 'rotateIn': {
                alpha = clamp(p, 0, 1);
                const sign = u.timingIndex % 2 === 0 ? 1 : -1;
                const rotDeg = sign * (1 - p) * 12;
                rotRad = (rotDeg * Math.PI) / 180;
                break;
              }
              case 'typewriter':
                alpha = localTime >= startTime ? 1 : 0;
                break;
              case 'blurIn':
                alpha = clamp(p, 0, 1);
                blurPx = (1 - p) * 8;
                break;
              case 'flicker':
                if (localTime < startTime) {
                  alpha = 0;
                } else if (rawProgress >= 0.6) {
                  alpha = 1;
                } else {
                  const step = Math.floor(localTime * 24);
                  const r = hash2(u.timingIndex * 19 + 3, step);
                  alpha = 0.2 + 0.8 * r;
                }
                break;
              case 'colorSweep': {
                alpha = 1;
                const fromC = parseHexColor(kinetic.sweepColor, '00e5ff');
                const toC = parseHexColor(track.color, 'ffffff');
                const sweepP = localTime < startTime ? 0 : clamp(p, 0, 1);
                const r = Math.round(lerp(fromC.r, toC.r, sweepP));
                const g = Math.round(lerp(fromC.g, toC.g, sweepP));
                const b = Math.round(lerp(fromC.b, toC.b, sweepP));
                unitColor = '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
                break;
              }
              case 'tracking':
                alpha = clamp(p, 0, 1);
                if (mode === 'word') {
                  posY = u.restY + (1 - p) * 24;
                } else {
                  const spreadOffset = (u.timingIndex - (totalUnits - 1) / 2) * 20 * (1 - p);
                  posX = u.restX + spreadOffset;
                }
                break;
              case 'scramble': {
                const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%';
                const step = Math.floor(frame / 2);
                if (rawProgress < 0) {
                  alpha = 0;
                } else if (rawProgress < 1) {
                  alpha = 1;
                  unitText = u.text
                    .split('')
                    .map((ch, idx) => (/\s/.test(ch) ? ch : glyphs[Math.floor(hash2(u.charIndex + idx, step) * glyphs.length) % glyphs.length]))
                    .join('');
                } else {
                  alpha = 1;
                  unitText = u.text;
                }
                break;
              }
              case 'counter': {
                alpha = rawProgress < 0 ? 0 : clamp(p * 1.4, 0, 1);
                const numMatch = u.text.match(/-?\d+(?:\.\d+)?/);
                if (numMatch) {
                  const targetNum = parseFloat(numMatch[0]);
                  const decimals = numMatch[0].includes('.') ? numMatch[0].split('.')[1].length : 0;
                  const curNum = (targetNum * clamp(p, 0, 1)).toFixed(decimals);
                  unitText = u.text.replace(numMatch[0], curNum);
                }
                break;
              }
              case 'blurText':
                alpha = clamp(p, 0, 1);
                posY = u.restY + (1 - p) * 16;
                scale = lerp(1.08, 1, p);
                blurPx = (1 - p) * 12;
                break;
              case 'splitText':
                alpha = clamp(p * 1.3, 0, 1);
                posY = u.restY + (1 - p) * 32;
                scaleX = 1;
                scaleY = clamp(0.4 + 0.6 * p, 0.1, 1.2);
                break;
              case 'shinyText': {
                alpha = 1;
                const sheenPos = ((localTime * 1.4) % 1.6) - 0.3;
                const unitNorm = totalUnits > 1 ? i / (totalUnits - 1) : 0.5;
                const sheen = Math.exp(-Math.pow((unitNorm - sheenPos) * 5.5, 2));
                const baseC = parseHexColor(track.color, 'ffffff');
                const r = Math.min(255, Math.round(lerp(baseC.r * 0.65, 255, sheen)));
                const g = Math.min(255, Math.round(lerp(baseC.g * 0.65, 255, sheen)));
                const b = Math.min(255, Math.round(lerp(baseC.b * 0.65, 255, sheen)));
                unitColor = '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
                break;
              }
              case 'gradientText': {
                alpha = 1;
                const phase = localTime * 2.2 + (totalUnits > 1 ? (i / totalUnits) * 4.0 : 0);
                const r = Math.round((0.5 + 0.5 * Math.cos(phase)) * 255);
                const g = Math.round((0.5 + 0.5 * Math.cos(phase + 2.094)) * 255);
                const b = Math.round((0.5 + 0.5 * Math.cos(phase + 4.188)) * 255);
                unitColor = '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
                break;
              }
              case 'glitchText': {
                const j = rawProgress < 1 && rawProgress >= 0 ? (hash2(i, Math.floor(frame / 2)) - 0.5) * 18 * (1 - p) : 0;
                const jy = rawProgress < 1 && rawProgress >= 0 ? (hash2(i + 7, Math.floor(frame / 2)) - 0.5) * 10 * (1 - p) : 0;
                alpha = rawProgress < 0 ? 0 : 1;
                posX = u.restX + j;
                posY = u.restY + jy;
                unitColor = rawProgress < 0.85 && rawProgress >= 0 && hash2(i, frame) > 0.7 ? '#22d3ee' : colorHex;
                break;
              }
              case 'decryptedText': {
                const cipher = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*';
                if (rawProgress < 0) {
                  alpha = 0.25;
                  unitText = u.text.split('').map((c, idx) => (/\s/.test(c) ? c : cipher[Math.floor(hash2(u.charIndex + idx, Math.floor(frame / 2)) * cipher.length)])).join('');
                } else if (rawProgress < 1) {
                  alpha = 0.85;
                  unitText = u.text.split('').map((c, idx) => (/\s/.test(c) ? c : cipher[Math.floor(hash2(u.charIndex + idx, Math.floor(frame / 2)) * cipher.length)])).join('');
                } else {
                  alpha = 1;
                  unitText = u.text;
                }
                unitColor = rawProgress < 1 ? '#22c55e' : colorHex;
                break;
              }
              case 'fallingText': {
                const bounceFn = resolveEasing({ id: 'bounce' });
                const bp = bounceFn(clamp(rawProgress, 0, 1));
                alpha = clamp(rawProgress * 3, 0, 1);
                posY = u.restY - (1 - bp) * 90;
                rotRad = (1 - bp) * ((i % 2 === 0 ? 1 : -1) * 0.25);
                break;
              }
              case 'trueFocus': {
                const focusIdx = (localTime * 2.2) % Math.max(1, totalUnits);
                const dist = Math.abs(i - focusIdx);
                const focused = dist < 0.85;
                alpha = focused ? 1 : 0.4;
                scale = focused ? 1.08 : 0.96;
                if (!focused) blurPx = 4;
                break;
              }
              case 'fuzzyText': {
                const fuzz = (hash2(i, frame) - 0.5) * 4.5;
                const fuzzY = (hash2(i + 19, frame) - 0.5) * 2.0;
                alpha = 0.92;
                posX = u.restX + fuzz;
                posY = u.restY + fuzzY;
                break;
              }
              case 'curvedLoop': {
                const normX = totalUnits > 1 ? (i / (totalUnits - 1)) * 2 - 1 : 0;
                const arcY = (normX * normX - 0.35) * 28 + Math.sin(localTime * 2.5 + i * 0.4) * 6;
                alpha = 1;
                posY = u.restY + arcY;
                rotRad = normX * 0.22;
                break;
              }
              case 'variableProximity': {
                const wavePos = ((localTime * 1.2) % 1.4) - 0.2;
                const unitNorm = totalUnits > 1 ? i / (totalUnits - 1) : 0.5;
                const prox = Math.exp(-Math.pow((unitNorm - wavePos) * 4.5, 2));
                alpha = 1;
                posY = u.restY - prox * 8;
                scale = 1 + prox * 0.45;
                break;
              }
              default:
                alpha = clamp(p, 0, 1);
                posY = u.restY + (1 - p) * distance;
                break;
            }

            const mod = applyKineticModifiers(
              {
                x: posX,
                y: posY,
                alpha,
                scaleX: scaleX ?? scale,
                scaleY: scaleY ?? scale,
                rotation: rotRad,
              },
              {
                index: i,
                totalUnits,
                easedP: p,
                localTime,
                fade: kinetic.fade,
                tracking: kinetic.tracking,
                skew: kinetic.skew,
                waveAmp: kinetic.waveAmp,
                waveSpeed: kinetic.waveSpeed,
                loopMotion: kinetic.loopMotion,
              },
            );

            if (mod.alpha <= 0.001 || (Math.abs(mod.scaleX) <= 0.0001 && Math.abs(mod.scaleY) <= 0.0001)) continue;

            ctx.save();
            ctx.translate(mod.x, mod.y);
            if (mod.rotation !== 0) ctx.rotate(mod.rotation);
            if (mod.skewX) ctx.transform(1, 0, Math.tan(mod.skewX), 1, 0, 0);
            if (mod.scaleX !== 1 || mod.scaleY !== 1) ctx.scale(mod.scaleX, mod.scaleY);
            ctx.globalAlpha = clamp(mod.alpha, 0, 1);
            ctx.fillStyle = unitColor;
            if (blurPx > 0.05) {
              ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
            }
            ctx.fillText(unitText, 0, 0);
            ctx.restore();
          }
        }
        ctx.restore();
        rt.textTexture!.needsUpdate = true;
      }
    }
  }

  // ---- video export sync ---- (see the Pixi renderer for the rationale)
  async beginVideoExport() {
    if (this.videoEls.size === 0) return;
    await Promise.all([...this.videoEls.values()].map(prepareVideoForSequentialExport));
    this.videoEls.forEach((video, url) => {
      if (!video.videoWidth || !video.videoHeight) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.exportVideoFrames.set(url, { canvas, ctx, texture });
    });
    this.croppedCache.forEach((tex) => tex.dispose());
    this.croppedCache.clear();
    this.invalidateTracks();
    this.syncAssets(true);
  }

  endVideoExport() {
    this.croppedCache.forEach((tex) => tex.dispose());
    this.croppedCache.clear();
    this.exportVideoFrames.forEach(({ texture }) => texture.dispose());
    this.exportVideoFrames.clear();
    this.invalidateTracks();
    this.syncAssets(true);
  }

  async seekVideos(frame: number) {
    if (this.videoEls.size === 0) return;
    const s = useSceneStore.getState();
    const t = frame / Math.max(1, s.fps);
    await Promise.all([...this.videoEls.values()].map((v) => advanceVideoForExport(v, t, s.fps, s.videoEnd)));
    this.videoEls.forEach((video, url) => {
      const snapshot = this.exportVideoFrames.get(url);
      if (snapshot) {
        snapshot.ctx.drawImage(video, 0, 0);
        snapshot.texture.needsUpdate = true;
      }
    });
  }

  resumeVideos() {
    this.videoEls.forEach((v) => { v.play().catch(() => { /* noop */ }); });
  }

  pauseVideos() {
    this.videoEls.forEach((v) => { try { v.pause(); } catch { /* noop */ } });
  }

  restartVideos() {
    this.videoEls.forEach((v) => {
      // Looping videos keep their own continuous playback clock. Only videos
      // frozen by the "hold" mode need to restart with the scene timeline.
      if (v.loop) return;
      try { v.currentTime = 0; v.play().catch(() => { /* noop */ }); } catch { /* noop */ }
    });
  }

  renderFrame(frame: number) {
    if (!this.ready || this.destroyed || !this.renderer) return;
    try {
      this.getFrameState(frame);
      if (!this.ready || this.destroyed || !this.renderer) return;
      const s = useSceneStore.getState();

      // The accumulator begins with the scene background.
      const isTransparent = s.background.source === 'transparent';
      const rawAlpha = isTransparent ? 0 : (s.background.alpha ?? 100);
      const alphaPct = (rawAlpha > 0 && rawAlpha <= 1) ? rawAlpha * 100 : rawAlpha;
      const bgAlpha = isTransparent ? 0 : Math.max(0, Math.min(1, alphaPct / 100));

      const fxCtx = {
        width: this.width * this.resolution,
        height: this.height * this.resolution,
        time: frame / Math.max(1, s.fps),
      };
      const liveFxKeys = new Set<string>();

      this.renderer.setRenderTarget(this.composeA);
      this.renderer.setClearColor(isTransparent ? 0x000000 : this.tmpBgColor.set(s.background.color), bgAlpha);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.scene, this.camera);

      let read = this.composeA;
      let write = this.composeB;
      if (s.background.source === 'shader' && bgAlpha > 0) {
        const shaderId = s.background.shaderId || 'rb-aurora';
        const bgDef = getEffect(shaderId);
        if (bgDef) {
          const bgKey = `__bg_shader__${shaderId}`;
          liveFxKeys.add(`${bgKey}:${shaderId}`);
          try {
            const mats = threeMaterialsFor(bgDef, bgKey, this.fxMaterials);
            const vals = { ...effectDefaults(shaderId), mix: 100, blend: 'Mix', area: 'Full frame', ...(s.background.shaderValues ?? {}) };
            for (let i = 0; i < mats.length; i++) {
              const mat = mats[i];
              applyThreeUniforms(mat, bgDef, vals, fxCtx, i);
              mat.uniforms.map.value = read.texture;
              this.fxQuad.material = mat;
              this.renderer.setRenderTarget(write);
              this.renderer.clear(true, false, false);
              this.renderer.render(this.fxScene, this.composeCam);
              [read, write] = [write, read];
            }
          } catch { /* shader bg fallback */ }
        }
      }
      const composeMaterial = this.composeQuad.material;
      const BLEND_MODE_MAP: Record<string, number> = {
        normal: 0,
        add: 1,
        'linear-dodge': 1,
        screen: 2,
        multiply: 3,
        darken: 4,
        lighten: 5,
        'color-burn': 6,
        'linear-burn': 7,
        'color-dodge': 8,
        overlay: 9,
        'soft-light': 10,
        'hard-light': 11,
        'vivid-light': 12,
        'linear-light': 13,
        'pin-light': 14,
        'hard-mix': 15,
        difference: 16,
        exclusion: 17,
        subtract: 18,
        divide: 19,
        saturation: 20,
        color: 21,
        luminosity: 22,
      };
      const HW_BLENDS = new Set(['normal', 'add', 'linear-dodge', 'multiply', 'subtract']);
      const totalFramesForFx = Math.max(1, Math.round(s.duration * s.fps));
      s.tracks.forEach((track) => {
        if (track.kind === 'adjustment') {
          if (!track.visible) return;
          const adjTime = resolveTrackTime(track, frame, totalFramesForFx);
          if (!adjTime.active) return;
          const adjKf = resolveTrackKeyframeState(track, frame, s.fps);
          const adjMul = Math.max(0, Math.min(1, adjKf.opacity * adjTime.envelope));
          for (const active of s.effects) {
            if (!active.enabled || active.scope !== `track:${track.id}`) continue;
            const def = getEffect(active.effectId);
            if (!def) continue;
            liveFxKeys.add(`${active.instanceId}:${active.effectId}`);
            try {
              const mats = threeMaterialsFor(def, active.instanceId, this.fxMaterials);
              const vals = { ...effectDefaults(def.meta.id), ...active.values };
              if (adjMul < 0.999) vals.mix = Number(vals.mix ?? 100) * adjMul;
              for (let i = 0; i < mats.length; i++) {
                const material = mats[i];
                applyThreeUniforms(material, def, vals, fxCtx, i);
                material.uniforms.map.value = read.texture;
                this.fxQuad.material = material;
                this.renderer.setRenderTarget(write);
                this.renderer.clear(true, false, false);
                this.renderer.render(this.fxScene, this.composeCam);
                [read, write] = [write, read];
              }
            } catch { /* shader guard */ }
          }
          return;
        }
        const rt = this.trackRTs.get(track.id);
        if (!rt?.active) return;

        const advSlots = track.kind === 'media' || !track.kind
          ? rt.slots.filter((sl) => {
              if (!sl.root.visible) return false;
              const a = s.assets.find((item) => item.id === sl.assetId);
              const bm = a?.blendMode && a.blendMode !== 'normal' ? a.blendMode : 'normal';
              return !HW_BLENDS.has(bm);
            })
          : [];

        if (advSlots.length > 0) {
          const advSet = new Set(advSlots);
          const origVis = rt.slots.map((sl) => sl.root.visible);
          // Pass 1: render non-advanced slots together
          rt.slots.forEach((sl) => { if (advSet.has(sl)) sl.root.visible = false; });
          this.renderer.setRenderTarget(rt.target);
          this.renderer.setClearColor(0x000000, 0);
          this.renderer.clear(true, true, true);
          this.renderer.render(rt.scene, rt.camera);
          composeMaterial.uniforms.baseMap.value = read.texture;
          composeMaterial.uniforms.layerMap.value = rt.target.texture;
          composeMaterial.uniforms.opacity.value = rt.opacity;
          composeMaterial.uniforms.blendMode.value = BLEND_MODE_MAP[rt.blend] ?? 0;
          this.renderer.setRenderTarget(write);
          this.renderer.clear(true, false, false);
          this.renderer.render(this.composeScene, this.composeCam);
          [read, write] = [write, read];

          // Pass 2: render each advanced-blend card individually and composite with its Photoshop blend mode
          for (const advSlot of advSlots) {
            rt.slots.forEach((sl) => { sl.root.visible = sl === advSlot; });
            this.renderer.setRenderTarget(rt.target);
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.clear(true, true, true);
            this.renderer.render(rt.scene, rt.camera);
            const a = s.assets.find((item) => item.id === advSlot.assetId);
            const bm = a?.blendMode ?? 'normal';
            composeMaterial.uniforms.baseMap.value = read.texture;
            composeMaterial.uniforms.layerMap.value = rt.target.texture;
            composeMaterial.uniforms.opacity.value = rt.opacity;
            composeMaterial.uniforms.blendMode.value = BLEND_MODE_MAP[bm] ?? 0;
            this.renderer.setRenderTarget(write);
            this.renderer.clear(true, false, false);
            this.renderer.render(this.composeScene, this.composeCam);
            [read, write] = [write, read];
          }
          rt.slots.forEach((sl, idx) => { sl.root.visible = origVis[idx]; });
          return;
        }

        // A layer owns its depth buffer. Z can never leak into another layer.
        this.renderer.setRenderTarget(rt.target);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        if (rt.paperShadow?.enabled) {
          if (!this.paperShadowPass) this.paperShadowPass = new PaperShadowPass();
          this.paperShadowPass.renderBehind(
            this.renderer,
            rt.scene,
            rt.camera,
            rt.target,
            this.width,
            this.height,
            rt.paperShadow,
          );
          this.renderer.setRenderTarget(rt.target);
          const prevAutoClear = this.renderer.autoClear;
          this.renderer.autoClear = false;
          try {
            this.renderer.render(rt.scene, rt.camera);
          } finally {
            this.renderer.autoClear = prevAutoClear;
          }
        } else {
          this.renderer.render(rt.scene, rt.camera);
        }

        let layerTexture: THREE.Texture = rt.target.texture;

        const isControlTruthy = (val: any) => val === true || val === 'on' || val === 'yes';
        const customEnabled = isControlTruthy(track.values?.cameraCustom);
        const enableDoF = customEnabled && isControlTruthy(track.values?.enableDoF);

        if (enableDoF && (rt.camera instanceof THREE.PerspectiveCamera)) {
          if (!rt.target.depthTexture) {
            rt.target.dispose();
            rt.target = this.makeTarget(true, true);
            this.renderer.setRenderTarget(rt.target);
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.clear(true, true, true);
            this.renderer.render(rt.scene, rt.camera);
          }
          try {
            if (!this.dofTarget) {
              this.dofTarget = this.makeTarget(false);
            }
            let rawFocusDist = Number(track.values?.focusDist ?? 1100);

            // If auto card tracking is enabled, keep the sharp focal plane centered on the active card
            if (isControlTruthy(track.values?.trackCard) && rt.slots.length > 0) {
              const sceneTotal = Math.max(1, Math.round(s.duration * s.fps));
              const localFrame = Math.max(0, Math.min(sceneTotal, Math.round(frame)));
              const activeIndex = Math.floor((localFrame / sceneTotal) * rt.slots.length) % rt.slots.length;
              const activeSlot = rt.slots[activeIndex];
              if (activeSlot?.root) {
                const wp = new THREE.Vector3();
                activeSlot.root.getWorldPosition(wp);
                const camDir = new THREE.Vector3();
                rt.camera.getWorldDirection(camDir);
                const planarDist = wp.sub(rt.camera.position).dot(camDir);
                if (planarDist > 10) {
                  rawFocusDist = planarDist;
                }
              }
            }

            const rawBlurAmount = Number(track.values?.focusBlur ?? track.values?.blurAmount ?? 45);
            const rawAperture = Number(track.values?.aperture ?? 35);

            const dofMat = this.getDofMaterial();
            dofMat.uniforms.tColor.value = rt.target.texture;
            dofMat.uniforms.tDepth.value = rt.target.depthTexture;
            dofMat.uniforms.uFocusDist.value = rawFocusDist;
            dofMat.uniforms.uAperture.value = rawAperture;
            dofMat.uniforms.uBlurAmount.value = rawBlurAmount;
            dofMat.uniforms.uNear.value = rt.camera.near;
            dofMat.uniforms.uFar.value = rt.camera.far;
            dofMat.uniforms.uResolution.value.set(
              this.width * this.resolution,
              this.height * this.resolution,
            );

            this.fxQuad.material = dofMat;
            this.renderer.setRenderTarget(this.dofTarget);
            this.renderer.clear(true, false, false);
            this.renderer.render(this.fxScene, this.composeCam);

            layerTexture = this.dofTarget.texture;
          } catch (err) {
            console.warn('[DoF] pass error, falling back:', err);
          }
        }

        const trackScopedEffects = s.effects.filter((active) =>
          active.enabled && (
            active.scope === `track:${track.id}` ||
            (active.scope === 'artwork' && track.kind !== 'text')
          )
        );
        if (trackScopedEffects.length > 0) {
          if (!this.dofTarget) this.dofTarget = this.makeTarget(false);
          let layerRead: THREE.WebGLRenderTarget = layerTexture === this.dofTarget.texture ? this.dofTarget : rt.target;
          let layerWrite: THREE.WebGLRenderTarget = layerRead === rt.target ? this.dofTarget : rt.target;
          for (const active of trackScopedEffects) {
            const def = getEffect(active.effectId);
            if (!def) continue;
            const instKey = `${active.instanceId}@${track.id}`;
            liveFxKeys.add(`${instKey}:${active.effectId}`);
            try {
              const mats = threeMaterialsFor(def, instKey, this.fxMaterials);
              const vals = { ...effectDefaults(def.meta.id), ...active.values };
              for (let i = 0; i < mats.length; i++) {
                const material = mats[i];
                applyThreeUniforms(material, def, vals, fxCtx, i);
                material.uniforms.map.value = layerRead.texture;
                this.fxQuad.material = material;
                this.renderer.setRenderTarget(layerWrite);
                this.renderer.clear(true, false, false);
                this.renderer.render(this.fxScene, this.composeCam);
                [layerRead, layerWrite] = [layerWrite, layerRead];
              }
            } catch { /* shader guard */ }
          }
          layerTexture = layerRead.texture;
        }

        composeMaterial.uniforms.baseMap.value = read.texture;
        composeMaterial.uniforms.layerMap.value = layerTexture;
        composeMaterial.uniforms.opacity.value = rt.opacity;
        composeMaterial.uniforms.blendMode.value = BLEND_MODE_MAP[rt.blend] ?? 0;
        this.renderer.setRenderTarget(write);
        this.renderer.clear(true, false, false);
        this.renderer.render(this.composeScene, this.composeCam);
        [read, write] = [write, read];
      });

      for (const active of s.effects) {
        if (!active.enabled) continue;
        if (active.scope && active.scope !== 'scene') continue;
        const def = getEffect(active.effectId);
        if (!def) continue;
        liveFxKeys.add(`${active.instanceId}:${active.effectId}`);
        try {
          const materiais = threeMaterialsFor(def, active.instanceId, this.fxMaterials);
          for (let i = 0; i < materiais.length; i++) {
            const material = materiais[i];
            applyThreeUniforms(material, def, { ...effectDefaults(def.meta.id), ...active.values }, fxCtx, i);
            material.uniforms.map.value = read.texture;
            this.fxQuad.material = material;
            this.renderer.setRenderTarget(write);
            this.renderer.clear(true, false, false);
            this.renderer.render(this.fxScene, this.composeCam);
            [read, write] = [write, read];
          }
        } catch { /* a shader that will not compile must not take the scene down */ }
      }
      dropThreeMaterials(liveFxKeys, this.fxMaterials);

      this.outputQuad.material.uniforms.map.value = read.texture;
      this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.outputScene, this.composeCam);

      // HUD pass (logo + safe-area) is deliberately outside global pixelation.
      this.renderer.autoClear = false;
      this.renderer.render(this.hud, this.hudCam);
      this.renderer.autoClear = true;
    } catch {
      // guard against renderer being disposed mid-frame or WebGL context lost
    }
  }

  captureFrame(frame: number, format?: 'png' | 'jpeg'): string {
    if (!this.ready || this.destroyed || !this.renderer) return '';
    this.renderFrame(frame);
    const s = useSceneStore.getState();
    const isTransparent = s.background.source === 'transparent';
    const rawAlpha = isTransparent ? 0 : (s.background.alpha ?? 100);
    const alphaPct = (rawAlpha > 0 && rawAlpha <= 1) ? rawAlpha * 100 : rawAlpha;
    if (format === 'png' || isTransparent || alphaPct < 100) {
      return this.renderer.domElement?.toDataURL?.('image/png') ?? '';
    }
    return this.renderer.domElement?.toDataURL?.('image/jpeg', 0.92) ?? '';
  }

  extractCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  hitTestCard(x: number, y: number): CardSlotBounds | null {
    if (!this.ready || !this.renderer || !this.width || !this.height) return null;
    const s = useSceneStore.getState();
    const ndcX = (x / this.width) * 2 - 1;
    const ndcY = -(y / this.height) * 2 + 1;
    const pointer = new THREE.Vector2(ndcX, ndcY);

    let closestHit: { bounds: CardSlotBounds; distance: number } | null = null;

    for (let trackOrder = s.tracks.length - 1; trackOrder >= 0; trackOrder--) {
      const track = s.tracks[trackOrder];
      const rt = this.trackRTs.get(track.id);
      if (!rt?.active) continue;

      this.raycaster.setFromCamera(pointer, rt.camera);

      if (track.kind === 'text' || track.kind === 'image') {
        if (!rt.textMesh || !rt.textMesh.visible) continue;
        const intersects = this.raycaster.intersectObject(rt.textMesh, false);
        if (intersects.length > 0) {
          const dist = intersects[0].distance;
          if (!closestHit || dist < closestHit.distance) {
            closestHit = {
              distance: dist,
              bounds: {
                trackId: track.id,
                slotIndex: 0,
                assetId: track.kind === 'image' ? `image_${track.id}` : `text_${track.id}`,
                assetName: track.kind === 'image' ? (track.name || 'Image') : (track.text || track.name || 'Text Layer'),
                cx: this.width / 2 + rt.group.position.x,
                cy: this.height / 2 - rt.group.position.y,
                width: (rt.textContentBounds?.width ?? 200) * rt.group.scale.x,
                height: (rt.textContentBounds?.height ?? 100) * rt.group.scale.y,
                rotation: -rt.group.rotation.z,
                depth: trackOrder * 1000,
                alpha: rt.opacity,
                distance: dist,
              },
            };
          }
        }
        continue;
      }

      for (let i = 0; i < rt.slots.length; i++) {
        const slot = rt.slots[i];
        if (!slot.root.visible) continue;

        const intersects = this.raycaster.intersectObjects([slot.front, slot.root], true);
        if (intersects.length > 0) {
          const dist = intersects[0].distance;
          if (!closestHit || dist < closestHit.distance) {
            closestHit = {
              distance: dist,
              bounds: {
                trackId: track.id,
                slotIndex: i,
                assetId: slot.assetId ?? `slot_${track.id}_${i}`,
                assetName: slot.assetName ?? `Media ${String(i + 1).padStart(2, '0')}`,
                assetUrl: slot.assetUrl,
                cx: x,
                cy: y,
                width: 200,
                height: 250,
                rotation: 0,
                depth: trackOrder * 1000 + i,
                alpha: rt.opacity,
                distance: dist,
              },
            };
          }
        }
      }
    }

    return closestHit ? closestHit.bounds : null;
  }

  pickFocusDistance(x: number, y: number): { distance: number; trackId?: string; point?: { x: number; y: number; z: number } } | null {
    if (!this.ready || !this.renderer || !this.width || !this.height) return null;
    const s = useSceneStore.getState();
    const ndcX = (x / this.width) * 2 - 1;
    const ndcY = -(y / this.height) * 2 + 1;
    const pointer = new THREE.Vector2(ndcX, ndcY);

    // Prefer active track if it is a 3D perspective track
    let activeRt: TrackRT3D | undefined;
    let activeTrackId = s.activeTrackId;
    if (activeTrackId) {
      activeRt = this.trackRTs.get(activeTrackId);
    }
    if (!activeRt?.active || !(activeRt.camera instanceof THREE.PerspectiveCamera)) {
      for (const t of s.tracks) {
        const rt = this.trackRTs.get(t.id);
        if (rt?.active && rt.camera instanceof THREE.PerspectiveCamera) {
          activeRt = rt;
          activeTrackId = t.id;
          break;
        }
      }
    }

    if (!activeRt || !(activeRt.camera instanceof THREE.PerspectiveCamera)) return null;

    this.raycaster.setFromCamera(pointer, activeRt.camera);

    // 1. Raycast against all visible objects in the track group (cards, 3D text, models)
    const objectsToTest: THREE.Object3D[] = [];
    activeRt.group.traverse((obj) => {
      if (obj.visible && (obj as THREE.Mesh).isMesh) {
        objectsToTest.push(obj);
      }
    });

    const intersects = this.raycaster.intersectObjects(objectsToTest, false);
    const camDir = new THREE.Vector3();
    activeRt.camera.getWorldDirection(camDir);

    if (intersects.length > 0) {
      const hitPoint = intersects[0].point;
      const planarDist = hitPoint.clone().sub(activeRt.camera.position).dot(camDir);
      return {
        distance: Math.max(1, planarDist),
        trackId: activeTrackId,
        point: { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z },
      };
    }

    // 2. Raycast against the track group's world plane
    const groupWorldPos = new THREE.Vector3();
    activeRt.group.getWorldPosition(groupWorldPos);
    const groupWorldNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(activeRt.group.getWorldQuaternion(new THREE.Quaternion()));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(groupWorldNormal, groupWorldPos);
    const hitPoint = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, hitPoint)) {
      const planarDist = hitPoint.clone().sub(activeRt.camera.position).dot(camDir);
      return {
        distance: Math.max(1, planarDist),
        trackId: activeTrackId,
        point: { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z },
      };
    }

    // 3. Fallback: camera planar distance to track center
    const fallbackDist = groupWorldPos.clone().sub(activeRt.camera.position).dot(camDir);
    return {
      distance: Math.max(1, fallbackDist),
      trackId: activeTrackId,
    };
  }

  destroy() {
    if (!this.ready && !this.renderer) return; // already destroyed
    this.ready = false;
    this.destroyed = true;
    if (this.contextCanvas) {
      if (this.onContextLost) this.contextCanvas.removeEventListener('webglcontextlost', this.onContextLost);
      if (this.onContextRestored) this.contextCanvas.removeEventListener('webglcontextrestored', this.onContextRestored);
      this.contextCanvas = null;
      this.onContextLost = null;
      this.onContextRestored = null;
    }
    this.texturePromises.clear();
    this.r3f?.destroy();
    this.r3f = null;
    this.trackRTs.forEach((rt) => {
      this.destroyTrack(rt);
    });
    this.trackRTs.clear();
    this.exportVideoFrames.forEach((t) => t.texture.dispose());
    this.exportVideoFrames.clear();
    this.textureCache.forEach((t) => t.dispose());
    this.textureCache.clear();
    this.croppedCache.forEach((t) => t.dispose());
    this.croppedCache.clear();
    this.videoEls.forEach((v) => { try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* noop */ } });
    this.videoEls.clear();
    this.placeholders.forEach((t) => t.dispose());
    this.placeholders.clear();
    this.cornerMaps.forEach((t) => t.dispose());
    this.cornerMaps.clear();
    this.gradientTex?.dispose();
    this.gradientTex = null;
    this.backgroundTex?.dispose();
    this.backgroundTex = null;
    this.backgroundGeneration++;
    this.composeA?.dispose();
    this.composeA = null;
    this.composeB?.dispose();
    this.composeB = null;
    this.dofTarget?.dispose();
    this.dofTarget = null;
    this.paperShadowPass?.dispose();
    this.paperShadowPass = undefined;
    this.paperSamplers.clear();
    unsubscribePaperBake(this.onPaperBakeReady);
    
    this.dofMaterial?.dispose();
    this.dofMaterial = null;
    this.composeQuad?.geometry.dispose();
    this.composeQuad?.material.dispose();
    this.composeQuad = null as any;
    this.fxQuad?.geometry.dispose();
    // The quad borrows its material from the output pass, DoF, or the effect cache.
    this.fxQuad = null as any;
    this.outputQuad?.geometry.dispose();
    this.outputQuad?.material.dispose();
    this.outputQuad = null as any;
    disposeThreeMaterials(this.fxMaterials);
    this.cardPlaneGeometry.dispose();
    this.cardBodyGeometry.dispose();
    this.bentCardGeometries.forEach((geometry) => geometry.dispose());
    this.bentCardGeometries.clear();
    this.envMapCache.forEach((t) => t.dispose());
    this.envMapCache.clear();
    this.dynamicEnv.dispose();
    this.pmrem?.dispose();
    this.pmrem = null;
    if (this.logoMesh) { this.logoMesh.geometry.dispose(); this.logoMesh.material.map?.dispose(); this.logoMesh.material.dispose(); this.logoMesh = null; }
    if (this.safeLine) { this.safeLine.geometry.dispose(); (this.safeLine.material as THREE.Material).dispose(); this.safeLine = null; }
    if (this.selectionLine) { this.selectionLine.geometry.dispose(); (this.selectionLine.material as THREE.Material).dispose(); this.selectionLine = null; }
    if (this.selectionHandles) { this.selectionHandles.geometry.dispose(); (this.selectionHandles.material as THREE.Material).dispose(); this.selectionHandles = null; }
    if (this.renderer) {
      try { this.renderer.dispose(); } catch { /* already lost */ }
      this.renderer = null as any;
    }
  }
}
