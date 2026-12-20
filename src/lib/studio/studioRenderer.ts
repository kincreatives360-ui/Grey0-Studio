import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getTemplate } from '@/templates';
import { getEffect } from '@/effects';
import { applyThreeUniforms, createThreeMaterialCache, disposeThreeMaterials, dropThreeMaterials, threeMaterialsFor } from '@/effects/adapters/three';
import { resolveEasing } from '@/lib/easing';
import { applyEntrance3D, applyExit3D } from '@/lib/transitions';
import { gradientSignature, normalizeGradientSpec, paintGradientCanvas } from '@/lib/gradient';
import { clamp } from '@/lib/motion';
import type { LayerTransform3D } from '@/lib/types';
import type { ActiveEffect, BackgroundSettings } from '@/store/sceneTypes';
import { SPRITE_BASE } from '@/lib/renderer3d/helpers';
import { loadImage } from '@/lib/textureLoad';
import {
  createCardShaderMaterial,
  createCustomShaderMaterial,
  getCardMaterialDef,
  getSubdividedCardGeometry,
  updateCardShaderUniforms,
  updateLiquidGlassUniforms,
  type CardMaterialId,
  type CustomMaterialPreset,
} from '@/lib/materials';
import { applyBehaviorStack, type BehaviorEvalContext, type Pose3D } from '@/lib/behaviors';
import { evaluateNodeGraph, type NodeGraph } from '@/lib/graph';
import { getAudioFftSnapshot } from '@/lib/audioFft';
import { useSceneStore } from '@/store/useSceneStore';
import { evaluateLayout } from '@/lib/layouts';
import { StudioDofPass } from './dofPass';
import { buildPortalClippingPlane, buildStudioAlphaMaskTexture } from './maskRenderer';
import { interpolateMorphCamera, interpolateMorphPose } from './shotSequencer';
import {
  evaluateLayerDisplacementAtFrame,
  evaluateLayerTransformAtFrame,
  evaluateShotCameraAtFrame,
  evaluateStudioProp,
} from './studioKeyframes';
import { makePlaceholderTex, renderShapeCanvas, renderTextCanvas } from './studioCanvasTextures';
import { AtmosphericParticles3D, DynamicSceneEnvironment } from '@/lib/renderer3d/environmentAndParticles';
import { applyColorPipeline, DEFAULT_COLOR_PIPELINE } from '@/lib/color/colorPipeline';
import { DEFAULT_PARTICLE_CONFIG, StudioParticleSystem } from '@/lib/studio/particleSystem';
import type {
StudioComposition,
StudioLayer,
StudioMaskConfig,
StudioMorphBridge,
StudioShot,
} from './types';

export type GizmoMode = 'off' | 'translate' | 'rotate' | 'scale';

const DEG = Math.PI / 180;

export interface StudioAssetRef {
  id: string;
  name: string;
  url: string;
  visible?: boolean;
}

export interface StudioHitResult {
  layerId: string;
  cardIndex: number | null;
  distance: number;
}

interface MeshEntry {
  mesh: THREE.Mesh;
  matId: CardMaterialId;
  customSig?: string;
  textSig?: string;
  shapeSig?: string;
  canvasTex?: THREE.CanvasTexture;
}

/**
 * Shared 3D Depth Stage Renderer for Grey0 Studio.
 * Renders Card Arrays, Standalone Media, Text, and Shapes inside ONE unified
 * Three.js depth buffer so objects genuinely interleave in Z-depth.
 */
export class StudioRenderer3D {
  private fxMaterials = createThreeMaterialCache();
  onDirty?: () => void;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 4 / 5, 1, 25000);
  private worldGroup = new THREE.Group();
  private keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
  private fillLight = new THREE.DirectionalLight(0xb8d4ff, 0.7);
  private hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e2028, 0.9);
  private floorMesh: THREE.Mesh | null = null;
  private floorReflector: Reflector | null = null;
  private planeGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
  private entries = new Map<string, MeshEntry>();
  private texCache = new Map<string, { tex: THREE.Texture; aspect: number }>();
  private loadingUrls = new Set<string>();
  private placeholders = new Map<string, THREE.CanvasTexture>();
  private raycaster = new THREE.Raycaster();
  private tmpColor = new THREE.Color();
  private dofPass: StudioDofPass | null = null;
  private maskTexCache = new Map<string, { sig: string; tex: THREE.CanvasTexture | null }>();
  private gizmo: TransformControls | null = null;
  private gizmoHelper: THREE.Object3D | null = null;
  private dynamicEnv = new DynamicSceneEnvironment();
  private particles3d = new AtmosphericParticles3D();
  private studioParticles = new StudioParticleSystem(DEFAULT_PARTICLE_CONFIG.count);
  private directorGuides = new THREE.Group();
  private shotCamProxy = new THREE.PerspectiveCamera(45, 4 / 5, 40, 2200);
  private shotCamHelper: THREE.CameraHelper | null = null;
  private lightGuideLine: THREE.Line | null = null;
  private lightGuideOrb: THREE.Mesh | null = null;
  private gltfLoader = new GLTFLoader();
  private propCache = new Map<string, THREE.Group>();
  private loadingProps = new Set<string>();
  private activePropNodes = new Map<string, THREE.Group>();
  private depthOverrideMat = new THREE.MeshDepthMaterial();
  private alphaOverrideMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  renderPass: 'beauty' | 'alpha' | 'depth' = 'beauty';
  private gizmoProxy = new THREE.Object3D();
  private gizmoDragging = false;
  private gizmoCallback: ((t: { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number }) => void) | null = null;
  private width = 1080;
  private height = 1350;
  private destroyed = false;

  // Classic Background (gradient/image) & Post-FX ping-pong pipeline
  private bgGradCanvas: HTMLCanvasElement | null = null;
  private bgGradTex: THREE.CanvasTexture | null = null;
  private bgGradSig = '';
  private fxTargetA: THREE.WebGLRenderTarget | null = null;
  private fxTargetB: THREE.WebGLRenderTarget | null = null;
  private fxRawTarget: THREE.WebGLRenderTarget | null = null;
  private fxScene = new THREE.Scene();
  private fxCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  private fxQuad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private fxOutputMat: THREE.ShaderMaterial | null = null;

  fxBypass = false;
  /** When non-null (0..1), splits the Studio viewport vertically: left = Raw 3D, right = Classic Post-FX */
  fxSplitX: number | null = null;

  // Director orbit camera offsets (radians + distance multiplier)
  directorAzimuth = 0.42;
  directorElevation = 0.22;
  directorZoom = 1.25;
  directorPanX = 0;
  directorPanY = 0;
  directorPanZ = 0;

  /** Pan the director camera target in screen space (right/up relative to current orbit). */
  panDirector(dx: number, dy: number): void {
    const scale = this.directorZoom * 1.4;
    const az = this.directorAzimuth;
    const el = clamp(this.directorElevation, -1.25, 1.25);
    const cosAz = Math.cos(az);
    const sinAz = Math.sin(az);
    const cosEl = Math.cos(el);
    const sinEl = Math.sin(el);
    // Camera right = (cosAz, 0, -sinAz); camera up = (-sinAz*sinEl, cosEl, -cosAz*sinEl)
    const rightMove = -dx * scale;
    const upMove = dy * scale;
    this.directorPanX += cosAz * rightMove + (-sinAz * sinEl) * upMove;
    this.directorPanY += cosEl * upMove;
    this.directorPanZ += (-sinAz) * rightMove + (-cosAz * sinEl) * upMove;
  }

  init(canvas: HTMLCanvasElement, width: number, height: number): void {
    this.width = width;
    this.height = height;
    const baseOpts: THREE.WebGLRendererParameters = {
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    };
    try {
      this.renderer = new THREE.WebGLRenderer({ ...baseOpts, powerPreference: 'high-performance' });
    } catch {
      try {
        this.renderer = new THREE.WebGLRenderer({ ...baseOpts, powerPreference: 'default' });
      } catch {
        this.renderer = new THREE.WebGLRenderer({ ...baseOpts, antialias: false });
      }
    }
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(width, height, false);
    applyColorPipeline(this.renderer, DEFAULT_COLOR_PIPELINE);
    this.renderer.localClippingEnabled = true;

    this.scene.add(this.worldGroup);
    this.scene.add(this.particles3d.points);
    this.studioParticles.mesh.visible = false;
    this.scene.add(this.studioParticles.mesh);
    this.scene.add(this.directorGuides);
    this.shotCamHelper = new THREE.CameraHelper(this.shotCamProxy);
    this.directorGuides.add(this.shotCamHelper);
    const orbGeo = new THREE.SphereGeometry(22, 16, 12);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.lightGuideOrb = new THREE.Mesh(orbGeo, orbMat);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.7 });
    this.lightGuideLine = new THREE.Line(lineGeo, lineMat);
    this.directorGuides.add(this.lightGuideOrb, this.lightGuideLine);
    this.directorGuides.visible = false;
    this.scene.add(this.gizmoProxy);
    this.keyLight.position.set(420, 620, 900);
    this.fillLight.position.set(-500, -240, 600);
    this.scene.add(this.keyLight, this.fillLight, this.hemiLight);

    const gizmo = new TransformControls(this.camera, canvas);
    gizmo.setSize(0.85);
    gizmo.addEventListener('dragging-changed', (ev: any) => {
      this.gizmoDragging = Boolean(ev.value);
    });
    gizmo.addEventListener('objectChange', () => {
      if (!this.gizmoDragging || !this.gizmoCallback) return;
      const p = this.gizmoProxy.position;
      const r = this.gizmoProxy.rotation;
      const s = this.gizmoProxy.scale;
      this.gizmoCallback({
        x: Math.round(p.x),
        y: Math.round(-p.y),
        z: Math.round(p.z),
        rx: Math.round(r.x / DEG),
        ry: Math.round(r.y / DEG),
        rz: Math.round(r.z / DEG),
        scale: Number(((s.x + s.y + s.z) / 3).toFixed(2)),
      });
    });
    const helper = gizmo.getHelper();
    helper.visible = false;
    this.scene.add(helper);
    this.gizmo = gizmo;
    this.gizmoHelper = helper;
  }

  isDraggingGizmo(): boolean {
    return this.gizmoDragging;
  }

  syncGizmo(
    mode: GizmoMode,
    target: { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number } | null,
    onChange: ((t: { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number }) => void) | null,
  ): void {
    this.gizmoCallback = onChange;
    if (!this.gizmo || !this.gizmoHelper) return;
    if (mode === 'off' || !target) {
      this.gizmo.detach();
      this.gizmoHelper.visible = false;
      return;
    }
    if (!this.gizmoDragging) {
      this.gizmoProxy.position.set(target.x, -target.y, target.z);
      this.gizmoProxy.rotation.set(target.rx * DEG, target.ry * DEG, target.rz * DEG);
      const sc = Math.max(0.05, target.scale);
      this.gizmoProxy.scale.set(sc, sc, sc);
    }
    this.gizmo.setMode(mode);
    if (this.gizmo.object !== this.gizmoProxy) {
      this.gizmo.attach(this.gizmoProxy);
    }
    this.gizmoHelper.visible = true;
  }

  private resolveMaskForLayer(
    layer: StudioLayer,
    shot: StudioShot,
  ): { alphaMap: THREE.CanvasTexture | null; clippingPlanes: THREE.Plane[] } {
    const mask: StudioMaskConfig | undefined = layer.mask;
    if (!mask || !mask.enabled || mask.kind === 'none') {
      const prev = this.maskTexCache.get(layer.id);
      if (prev) {
        prev.tex?.dispose();
        this.maskTexCache.delete(layer.id);
      }
      return { alphaMap: null, clippingPlanes: [] };
    }
    if (mask.kind === 'portal3d') {
      const prev = this.maskTexCache.get(layer.id);
      if (prev) {
        prev.tex?.dispose();
        this.maskTexCache.delete(layer.id);
      }
      const plane = buildPortalClippingPlane(mask);
      return { alphaMap: null, clippingPlanes: plane ? [plane] : [] };
    }
    const textSource =
      mask.kind === 'text' && mask.sourceLayerId
        ? shot.layers.find((l) => l.id === mask.sourceLayerId)?.textConfig
        : undefined;
    const sig = JSON.stringify({ mask, textSource });
    const cached = this.maskTexCache.get(layer.id);
    if (cached && cached.sig === sig) {
      return { alphaMap: cached.tex, clippingPlanes: [] };
    }
    cached?.tex?.dispose();
    const tex = buildStudioAlphaMaskTexture(mask, textSource);
    this.maskTexCache.set(layer.id, { sig, tex });
    return { alphaMap: tex, clippingPlanes: [] };
  }

  resize(width: number, height: number): void {
    if (!this.renderer || this.destroyed) return;
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
  }

  private signalGraphCache = new WeakMap<NodeGraph, NodeGraph>();

  /**
   * Evaluates custom signal nodes/edges in `layer.graph` (Oscillator, Audio FFT,
   * Time, Math, Remap) and applies their driven deltas onto `base` without
   * double-counting `layer.transform` or `layer.behaviors`.
   */
  private applyGraphSignals(
    layer: StudioLayer,
    base: Pose3D,
    evalCtx: BehaviorEvalContext,
  ): Pose3D {
    const graph = layer.graph;
    if (!graph || !graph.edges.some((e) => e.fromPortId !== 'pose' || e.toPortId !== 'pose')) {
      return base;
    }

    let signalGraph = this.signalGraphCache.get(graph);
    if (!signalGraph || signalGraph.edges !== graph.edges || signalGraph.nodes.length !== graph.nodes.length) {
      signalGraph = {
        id: graph.id,
        nodes: graph.nodes.map((n) => {
          if (n.type === 'transform3d') {
            return { ...n, params: {} };
          }
          if (n.type === 'behavior') {
            return { ...n, enabled: false };
          }
          return n;
        }),
        edges: graph.edges,
      };
      this.signalGraphCache.set(graph, signalGraph);
    }

    const hasAudio = Boolean(useSceneStore.getState().audioUrl);
    const audioFft = getAudioFftSnapshot(evalCtx.timeSec, hasAudio);
    const res = evaluateNodeGraph(signalGraph, {
      ...evalCtx,
      basePose: base,
      audioFft,
    });
    return res.finalPose;
  }

  private getTextureForUrl(url: string): { tex: THREE.Texture; aspect: number } | null {
    const cached = this.texCache.get(url);
    if (cached) return cached;
    if (!this.loadingUrls.has(url)) {
      this.loadingUrls.add(url);
      loadImage(url)
        .then((img) => {
          if (this.destroyed) return;
          const tex = new THREE.Texture(img);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          const aspect = (img.naturalWidth || img.width || 400) / Math.max(1, img.naturalHeight || img.height || 500);
          this.texCache.set(url, { tex, aspect });
          this.loadingUrls.delete(url);
          this.onDirty?.();
        })
        .catch(() => {
          this.loadingUrls.delete(url);
        });
    }
    return null;
  }

  private getPlaceholder(key: string, label: string): THREE.CanvasTexture {
    let tex = this.placeholders.get(key);
    if (!tex) {
      tex = makePlaceholderTex(label);
      this.placeholders.set(key, tex);
    }
    return tex;
  }

  private ensureEntry(key: string, matId: CardMaterialId, customMat?: CustomMaterialPreset): MeshEntry {
    const customSig = customMat ? `${customMat.id}:${customMat.customGlsl ?? ''}` : '';
    let entry = this.entries.get(key);
    if (entry && entry.matId === matId && (entry.customSig ?? '') === customSig) return entry;

    if (entry) {
      this.worldGroup.remove(entry.mesh);
      (entry.mesh.material as THREE.Material).dispose();
      entry.canvasTex?.dispose();
    }

    let mat: THREE.Material;
    let geo: THREE.BufferGeometry = this.planeGeo;
    if (customMat) {
      mat = createCustomShaderMaterial(customMat);
    } else if (matId !== 'none') {
      const def = getCardMaterialDef(matId);
      mat = createCardShaderMaterial(matId, THREE.DoubleSide);
      if (def?.needsSubdivision) geo = getSubdividedCardGeometry();
    } else {
      mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: true,
      });
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.worldGroup.add(mesh);
    entry = { mesh, matId, customSig };
    this.entries.set(key, entry);
    return entry;
  }

  private syncLighting(shot: StudioShot): void {
    const preset = shot.lighting.preset;
    const mult = clamp(shot.lighting.intensity, 0.1, 3);
    if (preset === 'twilight') {
      this.keyLight.color.set('#7dd3fc');
      this.fillLight.color.set('#f472b6');
      this.hemiLight.color.set('#c4b5fd');
    } else if (preset === 'warm') {
      this.keyLight.color.set('#fde68a');
      this.fillLight.color.set('#fed7aa');
      this.hemiLight.color.set('#fffbeb');
    } else if (preset === 'dramatic') {
      this.keyLight.color.set('#ffffff');
      this.fillLight.color.set('#334155');
      this.hemiLight.color.set('#475569');
    } else if (preset === 'neon') {
      this.keyLight.color.set('#22d3ee');
      this.fillLight.color.set('#e879f9');
      this.hemiLight.color.set('#818cf8');
    } else {
      this.keyLight.color.set('#ffffff');
      this.fillLight.color.set('#dbeafe');
      this.hemiLight.color.set('#f8fafc');
    }
    this.keyLight.intensity = 1.4 * mult;
    this.fillLight.intensity = 0.7 * mult;
    this.hemiLight.intensity = 0.9 * mult;

    const floorY = -this.height * 0.42 + (shot.lighting.floorOffsetY ?? 0);
    if (shot.lighting.reflectiveFloor) {
      if (!this.floorReflector) {
        const refGeo = new THREE.PlaneGeometry(3600, 3600);
        this.floorReflector = new Reflector(refGeo, {
          clipBias: 0.003,
          textureWidth: 1024,
          textureHeight: 1024,
          color: 0xd8dce8,
        });
        this.floorReflector.rotation.x = -Math.PI / 2;
        this.worldGroup.add(this.floorReflector);
      }
      if (!this.floorMesh) {
        const geo = new THREE.PlaneGeometry(3600, 3600);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x101116,
          roughness: 0.28,
          metalness: 0.65,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        });
        this.floorMesh = new THREE.Mesh(geo, mat);
        this.floorMesh.rotation.x = -Math.PI / 2;
        this.worldGroup.add(this.floorMesh);
      }
      const floorOpacity = clamp(shot.lighting.floorOpacity ?? 0.55, 0.05, 0.95);
      const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
      floorMat.color.set(shot.lighting.floorTint || '#101116');
      floorMat.opacity = 1 - floorOpacity;
      this.floorReflector.position.y = floorY;
      this.floorMesh.position.y = floorY + 0.5;
      this.floorReflector.visible = true;
      this.floorMesh.visible = true;
    } else {
      if (this.floorReflector) this.floorReflector.visible = false;
      if (this.floorMesh) this.floorMesh.visible = false;
    }
  }

  /** Compute the live 3D center of all visible scene meshes (for accurate camera framing). */
  getSceneFocusCenter(): { x: number; y: number; z: number } {
    const box = new THREE.Box3();
    let count = 0;
    for (const entry of this.entries.values()) {
      if (!entry.mesh.visible) continue;
      box.expandByObject(entry.mesh);
      count += 1;
    }
    if (count === 0 || box.isEmpty()) return { x: 0, y: 0, z: 0 };
    const center = new THREE.Vector3();
    box.getCenter(center);
    return { x: center.x, y: center.y, z: center.z };
  }

  private syncCamera(shot: StudioShot, timeSec: number, cameraView: 'active' | 'director', localFrame = 0): void {
    const cam = evaluateShotCameraAtFrame(shot, localFrame);
    const fov = clamp(cam.fov || 45, 12, 110);
    const aspect = this.width / Math.max(1, this.height);
    if (this.camera.fov !== fov || Math.abs(this.camera.aspect - aspect) > 1e-4) {
      this.camera.fov = fov;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    this.camera.up.set(0, 1, 0);
    // Keep reference distance anchored to 45° so changing FOV genuinely zooms/widens the lens
    const baseDist = (this.height / 2) / Math.tan((45 * DEG) / 2);

    if (cameraView === 'director') {
      const r = baseDist * clamp(this.directorZoom, 0.4, 3.2);
      const az = this.directorAzimuth;
      const el = clamp(this.directorElevation, -1.52, 1.52);
      const px = this.directorPanX;
      const py = this.directorPanY;
      const pz = this.directorPanZ;
      this.camera.position.set(
        px + Math.sin(az) * Math.cos(el) * r,
        py + Math.sin(el) * r,
        pz + Math.cos(az) * Math.cos(el) * r,
      );
      this.camera.lookAt(px, py, pz);

      this.directorGuides.visible = true;
      const sDist = baseDist * clamp(cam.distance || 1, 0.25, 4);
      const sPan = cam.pan * DEG;
      const sTilt = cam.tilt * DEG;
      const sx = cam.x + Math.sin(sPan) * Math.cos(sTilt) * sDist;
      const sy = -cam.y + Math.sin(sTilt) * sDist;
      const sz = cam.z + Math.cos(sPan) * Math.cos(sTilt) * sDist;
      this.shotCamProxy.fov = fov;
      this.shotCamProxy.aspect = aspect;
      this.shotCamProxy.far = Math.max(800, sDist * 1.45);
      this.shotCamProxy.updateProjectionMatrix();
      this.shotCamProxy.position.set(sx, sy, sz);
      this.shotCamProxy.lookAt(cam.x, -cam.y, cam.z);
      this.shotCamProxy.updateMatrixWorld(true);
      this.shotCamHelper?.update();

      if (this.lightGuideOrb && this.lightGuideLine) {
        this.lightGuideOrb.position.copy(this.keyLight.position);
        const posAttr = this.lightGuideLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, this.keyLight.position.x, this.keyLight.position.y, this.keyLight.position.z);
        posAttr.setXYZ(1, 0, 0, 0);
        posAttr.needsUpdate = true;
      }
      return;
    }
    this.directorGuides.visible = false;

    let dist = baseDist * clamp(cam.distance || 1, 0.25, 4);
    let pan = cam.pan * DEG;
    let tilt = cam.tilt * DEG;
    let roll = cam.roll * DEG;

    if (cam.mode === 'sway') {
      pan += Math.sin(timeSec * 0.7) * 0.14;
      tilt += Math.cos(timeSec * 0.5) * 0.06;
    } else if (cam.mode === 'orbit') {
      pan += timeSec * 0.35;
    } else if (cam.mode === 'dolly') {
      dist *= 1 - 0.14 * Math.sin(timeSec * 0.6);
    } else if (cam.mode === 'handheld') {
      pan += Math.sin(timeSec * 1.9) * 0.03 + Math.cos(timeSec * 3.1) * 0.015;
      tilt += Math.cos(timeSec * 1.5) * 0.025;
      roll += Math.sin(timeSec * 1.2) * 0.015;
    }

    this.camera.position.set(
      cam.x + Math.sin(pan) * Math.cos(tilt) * dist,
      -cam.y + Math.sin(tilt) * dist,
      cam.z + Math.cos(pan) * Math.cos(tilt) * dist,
    );
    this.camera.lookAt(cam.x, -cam.y, cam.z);
    if (roll !== 0) this.camera.rotateZ(roll);
  }

  private applyMeshVisuals(
    entry: MeshEntry,
    pose: Pose3D,
    w: number,
    h: number,
    tex: THREE.Texture,
    timeSec: number,
    matCfg?: { id: CardMaterialId; intensity?: number; scale?: number; tint?: string },
    keep2DOverlay?: boolean,
    maskEffect?: { alphaMap: THREE.CanvasTexture | null; clippingPlanes: THREE.Plane[] },
    customMat?: CustomMaterialPreset,
  ): void {
    const mesh = entry.mesh;
    mesh.position.set(pose.x, -pose.y, pose.z);
    mesh.rotation.set(pose.rx, pose.ry, pose.rz);
    mesh.scale.set(w * pose.scale * pose.scaleX, h * pose.scale * pose.scaleY, Math.max(1, w * pose.scale));
    mesh.visible = pose.alpha > 0.002 && pose.scale > 0.001;
    mesh.renderOrder = keep2DOverlay ? 10_000 : 0;

    if (customMat || entry.matId !== 'none') {
      const shaderMat = mesh.material as THREE.ShaderMaterial;
      shaderMat.depthTest = !keep2DOverlay;
      shaderMat.clippingPlanes = maskEffect?.clippingPlanes ?? [];
      this.tmpColor.set(customMat?.tint || matCfg?.tint || '#d8dde6');
      const baseCtx = {
        map: tex,
        useMap: true,
        time: timeSec,
        opacity: pose.alpha,
        dim: pose.dim,
        intensity: clamp(matCfg?.intensity ?? 0.8, 0, 1),
        scale: clamp(matCfg?.scale ?? 0.5, 0, 1),
        tint: this.tmpColor,
        cornerRadius: 0.04,
        aspect: w / Math.max(1, h),
        isBackface: false,
      };
      if (!customMat && entry.matId === 'liquid-glass') {
        updateLiquidGlassUniforms(shaderMat, {
          ...baseCtx,
          glassWidth: clamp(matCfg?.intensity ?? 0.8, 0, 1) * 0.25,
          glassRefraction: 0.55,
          glassDispersion: 0.35,
          glassBulge: 0.25,
          glassSoft: 0.2,
          glassFeather: 0.4,
          glassHighlight: 0.65,
          glassEdges: { top: 1, bottom: 1, left: 1, right: 1 },
          glassCurve: clamp(matCfg?.scale ?? 0.5, 0, 1),
        });
      } else {
        updateCardShaderUniforms(shaderMat, baseCtx);
      }
      if (customMat && shaderMat.uniforms.uRoughness) {
        shaderMat.uniforms.uRoughness.value = customMat.roughness;
        shaderMat.uniforms.uMetalness.value = customMat.metalness;
        shaderMat.uniforms.uIridescence.value = customMat.iridescence;
        shaderMat.uniforms.uClearcoat.value = customMat.clearcoat;
        shaderMat.uniforms.uNoiseScale.value = customMat.noiseScale;
      }
    } else {
      const basic = mesh.material as THREE.MeshBasicMaterial;
      if (basic.map !== tex) {
        basic.map = tex;
        basic.needsUpdate = true;
      }
      const nextAlphaMap = maskEffect?.alphaMap ?? null;
      if (basic.alphaMap !== nextAlphaMap) {
        basic.alphaMap = nextAlphaMap;
        basic.needsUpdate = true;
      }
      basic.clippingPlanes = maskEffect?.clippingPlanes ?? [];
      const lit = 1 - clamp(pose.dim, 0, 1);
      basic.color.setRGB(lit, lit, lit);
      basic.opacity = pose.alpha;
      basic.depthTest = !keep2DOverlay;
      basic.depthWrite = !keep2DOverlay && pose.alpha > 0.98 && !nextAlphaMap;
    }
  }

  private ensureFxPipeline(rw: number, rh: number): void {
    const makeRt = () =>
      new THREE.WebGLRenderTarget(rw, rh, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
      });
    if (!this.fxTargetA) this.fxTargetA = makeRt();
    else if (this.fxTargetA.width !== rw || this.fxTargetA.height !== rh) this.fxTargetA.setSize(rw, rh);
    if (!this.fxTargetB) this.fxTargetB = makeRt();
    else if (this.fxTargetB.width !== rw || this.fxTargetB.height !== rh) this.fxTargetB.setSize(rw, rh);
    if (!this.fxRawTarget) this.fxRawTarget = makeRt();
    else if (this.fxRawTarget.width !== rw || this.fxRawTarget.height !== rh) this.fxRawTarget.setSize(rw, rh);

    if (!this.fxOutputMat) {
      this.fxOutputMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tRaw: { value: null },
          tFx: { value: null },
          uSplitX: { value: -1.0 },
        },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: `
          uniform sampler2D tRaw;
          uniform sampler2D tFx;
          uniform float uSplitX;
          varying vec2 vUv;
          void main() {
            if (uSplitX >= 0.0 && vUv.x < uSplitX) {
              gl_FragColor = texture2D(tRaw, vUv);
            } else {
              gl_FragColor = texture2D(tFx, vUv);
            }
          }
        `,
      });
    }
    if (!this.fxQuad) {
      this.fxQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fxOutputMat);
      this.fxScene.add(this.fxQuad);
    }
  }

  private applyBackground(bgColor: string, background?: BackgroundSettings): void {
    if (!this.renderer) return;
    if (!background) {
      this.scene.background = null;
      this.renderer.setClearColor(this.tmpColor.set(bgColor || '#0c0c0f'), 1);
      return;
    }
    if (background.source === 'transparent') {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
      return;
    }
    const rawAlpha = background.alpha ?? 100;
    const alphaPct = rawAlpha > 0 && rawAlpha <= 1 ? rawAlpha * 100 : rawAlpha;
    const bgAlpha = clamp(alphaPct / 100, 0, 1);

    if (background.source === 'image' && background.imageUrl) {
      const loaded = this.getTextureForUrl(background.imageUrl);
      if (loaded) {
        this.scene.background = loaded.tex;
        this.renderer.setClearColor(this.tmpColor.set(background.color || '#0c0c0f'), bgAlpha);
        return;
      }
    }

    if (background.source === 'color' && background.gradient) {
      const spec = normalizeGradientSpec(background.gradientSpec, background.color, background.color2);
      const sig = `${gradientSignature(spec)}|${this.width}x${this.height}`;
      if (sig !== this.bgGradSig || !this.bgGradTex) {
        this.bgGradSig = sig;
        const gw = Math.min(1024, Math.max(256, Math.round(this.width * 0.5)));
        const gh = Math.min(1024, Math.max(256, Math.round(this.height * 0.5)));
        if (!this.bgGradCanvas) this.bgGradCanvas = document.createElement('canvas');
        this.bgGradCanvas.width = gw;
        this.bgGradCanvas.height = gh;
        paintGradientCanvas(this.bgGradCanvas, spec, gw, gh);
        if (!this.bgGradTex) {
          this.bgGradTex = new THREE.CanvasTexture(this.bgGradCanvas);
          this.bgGradTex.colorSpace = THREE.SRGBColorSpace;
        }
        this.bgGradTex.needsUpdate = true;
      }
      this.scene.background = this.bgGradTex;
      this.renderer.setClearColor(this.tmpColor.set(background.color || '#0c0c0f'), bgAlpha);
      return;
    }

    this.scene.background = null;
    this.renderer.setClearColor(this.tmpColor.set(background.color || bgColor || '#0c0c0f'), bgAlpha);
  }

  render(
    comp: StudioComposition,
    shot: StudioShot,
    frame: number,
    assets: StudioAssetRef[],
    cameraView: 'active' | 'director',
    bgColor = '#0c0c0f',
    effects?: ActiveEffect[],
    background?: BackgroundSettings,
  ): void {
    if (!this.renderer || this.destroyed) return;
    this.resize(comp.width, comp.height);
    this.applyBackground(bgColor, background);
    if (background) {
      this.dynamicEnv.update(this.renderer, this.scene, background);
    }

    const fps = Math.max(1, comp.fps);
    const totalFrames = Math.max(1, Math.round(shot.durationSec * fps));
    const localFrame = ((frame % totalFrames) + totalFrames) % totalFrames;
    const timeSec = localFrame / fps;

    this.syncLighting(shot);
    const particlePreset = shot.lighting.particles ?? 'none';
    const particleColor = shot.lighting.preset === 'neon' ? '#7dd3fc' : shot.lighting.preset === 'warm' ? '#fde68a' : '#ffffff';
    this.particles3d.update(
      particlePreset,
      timeSec,
      particleColor,
      shot.lighting.particleOpacity ?? 0.45,
    );
    this.studioParticles.mesh.visible = particlePreset === 'bokeh' || particlePreset === 'streaks';
    if (this.studioParticles.mesh.visible) {
      this.studioParticles.update(timeSec, { ...DEFAULT_PARTICLE_CONFIG, color: particleColor });
    }
    this.syncCamera(shot, timeSec, cameraView, localFrame);

    const usedKeys = new Set<string>();
    const activeLayerIds = new Set<string>();
    const visibleAssets = assets.filter((a) => a.visible !== false && a.url);
    const liveAssetUrls = new Set(visibleAssets.map((a) => a.url));
    const frameMap = new Map(shot.frames.map((f) => [f.id, f]));

    for (const layer of shot.layers) {
      if (!layer.visible) continue;
      if (
        (typeof layer.inFrame === 'number' && Number.isFinite(layer.inFrame) && localFrame < layer.inFrame) ||
        (typeof layer.outFrame === 'number' && Number.isFinite(layer.outFrame) && localFrame >= layer.outFrame)
      ) {
        continue;
      }
      activeLayerIds.add(layer.id);
      const parentFrame = layer.parentFrameId ? frameMap.get(layer.parentFrameId) : undefined;
      if (parentFrame && !parentFrame.visible) continue;

      const fx = parentFrame?.transform.x ?? 0;
      const fy = parentFrame?.transform.y ?? 0;
      const fz = parentFrame?.transform.z ?? 0;
      const fScale = parentFrame?.transform.scale ?? 1;
      const fOpacity = parentFrame?.transform.opacity ?? 1;
      const lt = evaluateLayerTransformAtFrame(layer, localFrame);
      const disp = evaluateLayerDisplacementAtFrame(layer, localFrame);
      const maskEffect = this.resolveMaskForLayer(layer, shot);
      const layerBehaviors = layer.keyframes
        ? layer.behaviors.map((b) => {
            const nextVals: Record<string, any> = { ...b.values };
            for (const k of Object.keys(nextVals)) {
              if (typeof nextVals[k] === 'number') {
                nextVals[k] = evaluateStudioProp(layer.keyframes, `beh.${b.instanceId}.${k}`, localFrame, nextVals[k]);
              }
            }
            return { ...b, values: nextVals };
          })
        : layer.behaviors;

      if (layer.kind === 'card-array') {
        const count = Math.max(1, layer.cardCount ?? 8);
        const tpl = layer.templateId ? getTemplate(layer.templateId) : null;
        const rawTplValues = layer.templateValues ?? {};
        const tplValues: Record<string, any> = layer.keyframes
          ? Object.fromEntries(
              Object.entries(rawTplValues).map(([k, v]) => [
                k,
                typeof v === 'number' ? evaluateStudioProp(layer.keyframes, `tpl.${k}`, localFrame, v) : v,
              ]),
            )
          : rawTplValues;
        const rawLayoutValues = layer.layoutValues ?? {};
        const layoutValues: Record<string, any> = layer.keyframes
          ? Object.fromEntries(
              Object.entries(rawLayoutValues).map(([k, v]) => [
                k,
                typeof v === 'number' ? evaluateStudioProp(layer.keyframes, `layout.${k}`, localFrame, v) : v,
              ]),
            )
          : rawLayoutValues;
        const ease = resolveEasing(tpl?.meta.defaultEasing ?? { id: 'smooth' });
        const ctx = {
          fps,
          width: comp.width,
          height: comp.height,
          duration: shot.durationSec,
          totalFrames,
          linearProgress: totalFrames > 1 ? localFrame / (totalFrames - 1) : 1,
          ease,
          easedPhase: (p: number) => Math.floor(p) + ease(p - Math.floor(p)),
          cardAspect: typeof tpl?.meta.cardAspect === 'number' ? tpl.meta.cardAspect : 4 / 5,
        };

        // Entity-level 3D transform (moves/rotates/scales the entire template formation as one entity)
        const entityScale = fScale * lt.scale;
        const entityEuler = new THREE.Euler(lt.rx * DEG, lt.ry * DEG, lt.rz * DEG, 'XYZ');
        const entityQuat = new THREE.Quaternion().setFromEuler(entityEuler);
        const entityOffsetX = fx + lt.x + (disp.x ?? 0);
        const entityOffsetY = fy + lt.y + (disp.y ?? 0);
        const entityOffsetZ = fz + lt.z + (disp.z ?? 0);
        const dispSpread = disp.spread ?? 1;
        const dispTwistRad = (disp.twist ?? 0) * DEG;

        const applyEntityAndCardAxes = (
          localX: number,
          localY: number,
          localZ: number,
          localRx: number,
          localRy: number,
          localRz: number,
          localScale: number,
          localAlpha: number,
          ov: StudioLayer['cardOverrides'] extends Record<number, infer T> | undefined ? T | undefined : never,
          cardIdx: number,
          localQuat?: { x: number; y: number; z: number; w: number },
        ): Pick<Pose3D, 'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz' | 'scale' | 'alpha'> => {
          const ovX = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.x`, localFrame, ov?.x ?? 0);
          const ovY = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.y`, localFrame, ov?.y ?? 0);
          const ovZ = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.z`, localFrame, ov?.z ?? 0);
          const ovRx = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.rx`, localFrame, ov?.rx ?? 0, true);
          const ovRy = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.ry`, localFrame, ov?.ry ?? 0, true);
          const ovRz = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.rz`, localFrame, ov?.rz ?? 0, true);
          const ovScale = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.scale`, localFrame, ov?.scale ?? 1);
          const ovOp = evaluateStudioProp(layer.keyframes, `card.${cardIdx}.opacity`, localFrame, ov?.opacity ?? 1);

          // Apply entity-level displacement spread & twist around formation center
          const sx = localX * dispSpread * entityScale;
          const sy = localY * dispSpread * entityScale;
          const sz = localZ * dispSpread * entityScale;
          const pos = new THREE.Vector3(sx, sy, sz);
          if (dispTwistRad !== 0) {
            const twistAngle = dispTwistRad * ((cardIdx / Math.max(1, count - 1)) - 0.5);
            pos.applyAxisAngle(new THREE.Vector3(0, 1, 0), twistAngle);
          }
          pos.applyQuaternion(entityQuat);

          // Combine entity rotation + card animation rotation + per-card individual-axis rotation
          const cardQuat = localQuat
            ? new THREE.Quaternion(localQuat.x, localQuat.y, localQuat.z, localQuat.w).normalize()
            : new THREE.Quaternion().setFromEuler(new THREE.Euler(localRx, localRy, localRz, 'XYZ'));
          const ovQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(ovRx * DEG, ovRy * DEG, ovRz * DEG, 'XYZ'));
          const combinedQuat = entityQuat.clone().multiply(cardQuat).multiply(ovQuat);
          const combinedEuler = new THREE.Euler().setFromQuaternion(combinedQuat, 'XYZ');

          // Per-card offset (ovX, ovY, ovZ) moves along the card's own individual axes
          const cardLocalOffset = new THREE.Vector3(ovX, ovY, ovZ).applyQuaternion(combinedQuat);

          return {
            x: entityOffsetX + pos.x + cardLocalOffset.x,
            y: entityOffsetY + pos.y + cardLocalOffset.y,
            z: entityOffsetZ + pos.z + cardLocalOffset.z,
            rx: combinedEuler.x,
            ry: combinedEuler.y,
            rz: combinedEuler.z,
            scale: entityScale * localScale * ovScale,
            alpha: fOpacity * lt.opacity * localAlpha * ovOp,
          };
        };

        const startF = typeof layer.inFrame === 'number' && Number.isFinite(layer.inFrame) ? Math.max(0, layer.inFrame) : 0;
        const endF = typeof layer.outFrame === 'number' && Number.isFinite(layer.outFrame) ? Math.min(totalFrames, layer.outFrame) : totalFrames;
        const layerTimeSec = Math.max(0, localFrame - startF) / fps;
        const layerDurSec = Math.max(0.1, (endF - startF) / fps);
        const hasEntrance = Boolean(layer.entrance && layer.entrance.preset && layer.entrance.preset !== 'none');
        const hasExit = Boolean(layer.exit && layer.exit.preset && layer.exit.preset !== 'none');

        for (let i = 0; i < count; i++) {
          const ov = layer.cardOverrides?.[i];
          const key = `${layer.id}:card:${i}`;
          usedKeys.add(key);

          let base: Pose3D;
          if (ov?.detached) {
            const p = applyEntityAndCardAxes(0, 0, 0, 0, 0, 0, 1, 1, ov, i);
            base = { ...p, scaleX: 1, scaleY: 1, dim: 0, bend: 0, curl: 0 };
          } else if (tpl?.transform3d) {
            const t3 = tpl.transform3d(localFrame, i, count, tplValues, ctx);
            const p = applyEntityAndCardAxes(
              t3.x,
              t3.y,
              t3.z,
              t3.rotationX ?? 0,
              t3.rotationY ?? 0,
              t3.rotationZ ?? 0,
              t3.scale,
              t3.alpha,
              ov,
              i,
              t3.quaternion,
            );
            base = { ...p, scaleX: 1, scaleY: 1, dim: t3.dim ?? 0, bend: t3.bend ?? 0, curl: t3.curl ?? 0 };
          } else if (tpl) {
            const t2 = tpl.transform(localFrame, i, count, tplValues, ctx);
            const p = applyEntityAndCardAxes(
              t2.x,
              t2.y,
              (t2.depth ?? 0) * 10,
              0,
              0,
              -(t2.rotation ?? 0),
              t2.scale,
              t2.alpha,
              ov,
              i,
            );
            base = { ...p, scaleX: t2.scaleX ?? 1, scaleY: t2.scaleY ?? 1, dim: t2.dim ?? 0, bend: 0, curl: 0 };
          } else {
            // Procedural Layout (10 user-configurable layouts: strip, grid, parallax, ring, sphere, helix, etc.)
            const lp = evaluateLayout(layer.layoutId ?? 'strip', i, count, layoutValues, {
              width: comp.width,
              height: comp.height,
              timeSec,
              durationSec: shot.durationSec,
              cardAspect: ctx.cardAspect,
            });
            const p = applyEntityAndCardAxes(lp.x, lp.y, lp.z, lp.rx, lp.ry, lp.rz, lp.scale, lp.alpha, ov, i);
            base = { ...p, scaleX: lp.scaleX, scaleY: lp.scaleY, dim: lp.dim, bend: lp.bend, curl: lp.curl };
          }

          if (hasEntrance || hasExit) {
            let t3d: LayerTransform3D = {
              x: base.x,
              y: base.y,
              z: base.z,
              scale: base.scale,
              alpha: base.alpha,
              rotationX: base.rx,
              rotationY: base.ry,
              rotationZ: base.rz,
              curl: base.curl,
            };
            if (hasEntrance && layer.entrance) {
              t3d = applyEntrance3D(t3d, layer.entrance, i, count, layerTimeSec, layerDurSec);
            }
            if (hasExit && layer.exit) {
              t3d = applyExit3D(t3d, layer.exit, i, count, layerTimeSec, layerDurSec);
            }
            base.x = t3d.x;
            base.y = t3d.y;
            base.z = t3d.z;
            base.scale = t3d.scale;
            base.alpha = t3d.alpha;
            base.rx = t3d.rotationX ?? base.rx;
            base.ry = t3d.rotationY ?? base.ry;
            base.rz = t3d.rotationZ ?? base.rz;
            if (t3d.curl !== undefined) base.curl = t3d.curl;
          }

          const evalCtx: BehaviorEvalContext = {
            timeSec,
            durationSec: shot.durationSec,
            frame: localFrame,
            fps,
            index: i,
            count,
            width: comp.width,
            height: comp.height,
            cameraPanRad: shot.camera.pan * DEG,
            cameraTiltRad: shot.camera.tilt * DEG,
          };
          let pose = this.applyGraphSignals(layer, base, evalCtx);
          pose = applyBehaviorStack(pose, layerBehaviors, evalCtx);
          if (ov?.behaviors?.length) {
            pose = applyBehaviorStack(pose, ov.behaviors, evalCtx);
          }

          const matCfg = ov?.material?.id && ov.material.id !== 'none' ? ov.material : layer.material;
          const matId: CardMaterialId = matCfg?.id ?? 'none';
          const entry = this.ensureEntry(key, matId, layer.customMaterial);
          entry.mesh.userData = { layerId: layer.id, cardIndex: i };

          const overrideAsset = ov?.assetId ? visibleAssets.find((a) => a.id === ov.assetId) : undefined;
          const asset = overrideAsset ?? visibleAssets[i % Math.max(1, visibleAssets.length)];
          const loaded = asset ? this.getTextureForUrl(asset.url) : null;
          const tex = loaded?.tex ?? this.getPlaceholder(`ph_${i}`, String(i + 1));
          const cardAspect = ctx.cardAspect;
          const cardW = SPRITE_BASE * Math.min(1, cardAspect);
          const cardH = SPRITE_BASE * Math.min(1, 1 / cardAspect);

          this.applyMeshVisuals(entry, pose, cardW, cardH, tex, timeSec, matCfg, layer.keep2DOverlay, maskEffect, layer.customMaterial);
        }
      } else {
        const key = `${layer.id}:single`;
        usedKeys.add(key);
        const matId: CardMaterialId = layer.material?.id ?? 'none';
        const entry = this.ensureEntry(key, matId, layer.customMaterial);
        entry.mesh.userData = { layerId: layer.id, cardIndex: null };
        if (layer.kind === 'adjustment') {
          entry.mesh.visible = false;
          continue;
        }
        if (layer.kind === 'model3d') {
          entry.mesh.visible = false;
          const url = layer.propUrl || '/3d/saturn.glb';
          this.syncProp3d(layer.id, url, lt, layerBehaviors, {
            timeSec,
            durationSec: shot.durationSec,
            frame: localFrame,
            fps,
            index: 0,
            count: 1,
            width: comp.width,
            height: comp.height,
            cameraPanRad: shot.camera.pan * DEG,
            cameraTiltRad: shot.camera.tilt * DEG,
          });
          continue;
        }

        const startF = typeof layer.inFrame === 'number' && Number.isFinite(layer.inFrame) ? Math.max(0, layer.inFrame) : 0;
        const endF = typeof layer.outFrame === 'number' && Number.isFinite(layer.outFrame) ? Math.min(totalFrames, layer.outFrame) : totalFrames;
        const layerTimeSec = Math.max(0, localFrame - startF) / fps;
        const layerDurSec = Math.max(0.1, (endF - startF) / fps);
        const hasEntrance = Boolean(layer.entrance && layer.entrance.preset && layer.entrance.preset !== 'none');
        const hasExit = Boolean(layer.exit && layer.exit.preset && layer.exit.preset !== 'none');

        const base: Pose3D = {
          x: fx + lt.x,
          y: fy + lt.y,
          z: fz + lt.z,
          rx: lt.rx * DEG,
          ry: lt.ry * DEG,
          rz: lt.rz * DEG,
          scale: fScale * lt.scale,
          scaleX: lt.scaleX ?? 1,
          scaleY: lt.scaleY ?? 1,
          alpha: fOpacity * lt.opacity,
          dim: 0,
          bend: 0,
          curl: 0,
        };
        if (hasEntrance || hasExit) {
          let t3d: LayerTransform3D = {
            x: base.x,
            y: base.y,
            z: base.z,
            scale: base.scale,
            alpha: base.alpha,
            rotationX: base.rx,
            rotationY: base.ry,
            rotationZ: base.rz,
          };
          if (hasEntrance && layer.entrance) {
            t3d = applyEntrance3D(t3d, layer.entrance, 0, 1, layerTimeSec, layerDurSec);
          }
          if (hasExit && layer.exit) {
            t3d = applyExit3D(t3d, layer.exit, 0, 1, layerTimeSec, layerDurSec);
          }
          base.x = t3d.x;
          base.y = t3d.y;
          base.z = t3d.z;
          base.scale = t3d.scale;
          base.alpha = t3d.alpha;
          base.rx = t3d.rotationX ?? base.rx;
          base.ry = t3d.rotationY ?? base.ry;
          base.rz = t3d.rotationZ ?? base.rz;
        }
        const evalCtx: BehaviorEvalContext = {
          timeSec,
          durationSec: shot.durationSec,
          frame: localFrame,
          fps,
          index: 0,
          count: 1,
          width: comp.width,
          height: comp.height,
          cameraPanRad: shot.camera.pan * DEG,
          cameraTiltRad: shot.camera.tilt * DEG,
        };
        const signalBase = this.applyGraphSignals(layer, base, evalCtx);
        const pose = applyBehaviorStack(signalBase, layerBehaviors, evalCtx);

        let tex: THREE.Texture;
        let w = 360;
        let h = 360;

        if (layer.kind === 'media') {
          const asset = visibleAssets.find((a) => a.id === layer.mediaAssetId) ?? visibleAssets[0];
          const loaded = asset ? this.getTextureForUrl(asset.url) : null;
          tex = loaded?.tex ?? this.getPlaceholder('media_empty', 'MEDIA');
          const asp = loaded?.aspect ?? 1;
          w = 420 * Math.min(1, asp);
          h = 420 * Math.min(1, 1 / asp);
        } else if (layer.kind === 'text' && layer.textConfig) {
          const sig = JSON.stringify(layer.textConfig);
          if (entry.textSig !== sig || !entry.canvasTex) {
            entry.canvasTex?.dispose();
            const built = renderTextCanvas(layer.textConfig);
            entry.canvasTex = built.tex;
            entry.textSig = sig;
          }
          tex = entry.canvasTex;
          const img = tex.image as HTMLCanvasElement;
          w = (img?.width ?? 400) / 2;
          h = (img?.height ?? 140) / 2;
        } else if (layer.kind === 'shape' && layer.shapeConfig) {
          const sig = JSON.stringify(layer.shapeConfig);
          if (entry.shapeSig !== sig || !entry.canvasTex) {
            entry.canvasTex?.dispose();
            const built = renderShapeCanvas(layer.shapeConfig);
            entry.canvasTex = built.tex;
            entry.shapeSig = sig;
          }
          tex = entry.canvasTex;
          w = layer.shapeConfig.width;
          h = layer.shapeConfig.height;
        } else {
          tex = this.getPlaceholder('obj', layer.name.slice(0, 4).toUpperCase());
        }

        this.applyMeshVisuals(entry, pose, w, h, tex, timeSec, layer.material, layer.keep2DOverlay, maskEffect, layer.customMaterial);
      }
    }

    // Hide & prune unused meshes, mask textures, and evicted asset textures
    for (const [key, entry] of this.entries) {
      if (!usedKeys.has(key)) {
        this.worldGroup.remove(entry.mesh);
        (entry.mesh.material as THREE.Material).dispose();
        entry.canvasTex?.dispose();
        this.entries.delete(key);
      }
    }
    for (const [lid, grp] of this.activePropNodes) {
      if (!activeLayerIds.has(lid)) {
        this.worldGroup.remove(grp);
        this.activePropNodes.delete(lid);
      }
    }
    for (const [layerId, entry] of this.maskTexCache) {
      if (!activeLayerIds.has(layerId)) {
        entry.tex?.dispose();
        this.maskTexCache.delete(layerId);
      }
    }
    if (this.texCache.size > 48) {
      for (const [url, entry] of this.texCache) {
        if (!liveAssetUrls.has(url)) {
          entry.tex.dispose();
          this.texCache.delete(url);
        }
      }
    }

    this.presentFrame(shot, cameraView, timeSec, effects);
  }

  private presentFrame(
    shot: StudioShot,
    cameraView: 'active' | 'director',
    timeSec: number,
    effects?: ActiveEffect[],
  ): void {
    if (!this.renderer || this.destroyed) return;
    const activeEffects = !this.fxBypass && Array.isArray(effects)
      ? effects.filter((e) => e.enabled && getEffect(e.effectId))
      : [];
    const runPostFx = activeEffects.length > 0;
    if (!runPostFx && this.fxMaterials.size) disposeThreeMaterials(this.fxMaterials);

    if (runPostFx) {
      const dbSize = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      const rw = Math.max(1, Math.round(dbSize.x || this.width));
      const rh = Math.max(1, Math.round(dbSize.y || this.height));
      this.ensureFxPipeline(rw, rh);

      // Render raw 3D scene (without gizmo so transform handles stay crisp)
      const prevGizmoVis = this.gizmoHelper?.visible ?? false;
      if (this.gizmoHelper) this.gizmoHelper.visible = false;
      this.renderer.setScissorTest(false);
      this.renderer.setRenderTarget(this.fxRawTarget!);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.scene, this.camera);

      // Ping-pong Classic post-processing shaders
      let read: THREE.WebGLRenderTarget = this.fxRawTarget!;
      let write: THREE.WebGLRenderTarget = this.fxTargetA!;
      const fxCtx = { width: rw, height: rh, time: timeSec };
      const liveFxKeys = new Set<string>();
      for (const active of activeEffects) {
        liveFxKeys.add(`${active.instanceId}:${active.effectId}`);
        const def = getEffect(active.effectId);
        if (!def) continue;
        try {
          const mats = threeMaterialsFor(def, active.instanceId, this.fxMaterials);
          for (let i = 0; i < mats.length; i++) {
            const mat = mats[i];
            applyThreeUniforms(mat, def, active.values, fxCtx, i);
            mat.uniforms.map.value = read.texture;
            this.fxQuad!.material = mat;
            this.renderer.setRenderTarget(write);
            this.renderer.clear(true, false, false);
            this.renderer.render(this.fxScene, this.fxCam);
            read = write;
            write = read === this.fxTargetA ? this.fxTargetB! : this.fxTargetA!;
          }
        } catch { /* shader compile error must not crash studio viewport */ }
      }
      dropThreeMaterials(liveFxKeys, this.fxMaterials);

      // Composite final output (supporting interactive A/B Split-Wipe)
      this.fxOutputMat!.uniforms.tRaw.value = this.fxRawTarget!.texture;
      this.fxOutputMat!.uniforms.tFx.value = read.texture;
      this.fxOutputMat!.uniforms.uSplitX.value = this.fxSplitX !== null ? clamp(this.fxSplitX, 0, 1) : -1.0;
      this.fxQuad!.material = this.fxOutputMat!;
      this.renderer.setRenderTarget(null);
      this.renderer.setViewport(0, 0, this.width, this.height);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.fxScene, this.fxCam);
      if (this.gizmoHelper) this.gizmoHelper.visible = prevGizmoVis;
    } else if (shot.camera.dofEnabled && cameraView === 'active') {
      const dbSize = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      const dofW = Math.max(1, Math.round(dbSize.x || this.width));
      const dofH = Math.max(1, Math.round(dbSize.y || this.height));
      if (!this.dofPass) {
        this.dofPass = new StudioDofPass(dofW, dofH);
      } else {
        this.dofPass.resize(dofW, dofH);
      }
      const prevGizmoVis = this.gizmoHelper?.visible ?? false;
      if (this.gizmoHelper) this.gizmoHelper.visible = false;
      this.dofPass.render(
        this.renderer,
        this.scene,
        this.camera,
        shot.camera.focusDistance,
        shot.camera.aperture,
        shot.camera.bokehShape,
      );
      if (this.gizmoHelper) this.gizmoHelper.visible = prevGizmoVis;
    } else {
      const prevBg = this.scene.background;
      const prevOverride = this.scene.overrideMaterial;
      if (this.renderPass === 'depth') {
        this.scene.background = new THREE.Color(0x000000);
        this.scene.overrideMaterial = this.depthOverrideMat;
      } else if (this.renderPass === 'alpha') {
        this.scene.background = new THREE.Color(0x000000);
        this.scene.overrideMaterial = this.alphaOverrideMat;
      }
      this.renderer.setScissorTest(false);
      this.renderer.setRenderTarget(null);
      this.renderer.setViewport(0, 0, this.width, this.height);
      this.renderer.render(this.scene, this.camera);
      this.scene.background = prevBg;
      this.scene.overrideMaterial = prevOverride;
    }
  }

  private sampleCardPose(
    comp: StudioComposition,
    shot: StudioShot,
    layer: StudioLayer,
    index: number,
    count: number,
    localFrame: number,
  ): Pose3D {
    const fps = Math.max(1, comp.fps);
    const totalFrames = Math.max(1, Math.round(shot.durationSec * fps));
    const timeSec = localFrame / fps;
    const lt = evaluateLayerTransformAtFrame(layer, localFrame);
    const ov = layer.cardOverrides?.[index];
    const tpl = layer.templateId ? getTemplate(layer.templateId) : null;
    const tplValues = layer.templateValues ?? {};
    const ease = resolveEasing(tpl?.meta.defaultEasing ?? { id: 'smooth' });
    const cardAspect = typeof tpl?.meta.cardAspect === 'number' ? tpl.meta.cardAspect : 4 / 5;
    const ctx = {
      fps,
      width: comp.width,
      height: comp.height,
      duration: shot.durationSec,
      totalFrames,
      linearProgress: totalFrames > 1 ? localFrame / (totalFrames - 1) : 1,
      ease,
      easedPhase: (p: number) => Math.floor(p) + ease(p - Math.floor(p)),
      cardAspect,
    };

    let base: Pose3D;
    if (tpl?.transform3d) {
      const t3 = tpl.transform3d(localFrame, index, count, tplValues, ctx);
      base = {
        x: lt.x + t3.x + (ov?.x ?? 0),
        y: lt.y + t3.y + (ov?.y ?? 0),
        z: lt.z + t3.z + (ov?.z ?? 0),
        rx: (t3.rotationX ?? 0) + (lt.rx + (ov?.rx ?? 0)) * DEG,
        ry: (t3.rotationY ?? 0) + (lt.ry + (ov?.ry ?? 0)) * DEG,
        rz: (t3.rotationZ ?? 0) + (lt.rz + (ov?.rz ?? 0)) * DEG,
        scale: lt.scale * t3.scale * (ov?.scale ?? 1),
        scaleX: 1,
        scaleY: 1,
        alpha: lt.opacity * t3.alpha * (ov?.opacity ?? 1),
        dim: t3.dim ?? 0,
        bend: t3.bend ?? 0,
        curl: t3.curl ?? 0,
      };
    } else if (tpl) {
      const t2 = tpl.transform(localFrame, index, count, tplValues, ctx);
      base = {
        x: lt.x + t2.x + (ov?.x ?? 0),
        y: lt.y + t2.y + (ov?.y ?? 0),
        z: lt.z + (t2.depth ?? 0) * 10 + (ov?.z ?? 0),
        rx: (lt.rx + (ov?.rx ?? 0)) * DEG,
        ry: (lt.ry + (ov?.ry ?? 0)) * DEG,
        rz: -(t2.rotation ?? 0) + (lt.rz + (ov?.rz ?? 0)) * DEG,
        scale: lt.scale * t2.scale * (ov?.scale ?? 1),
        scaleX: t2.scaleX ?? 1,
        scaleY: t2.scaleY ?? 1,
        alpha: lt.opacity * t2.alpha * (ov?.opacity ?? 1),
        dim: t2.dim ?? 0,
        bend: 0,
        curl: 0,
      };
    } else {
      const lp = evaluateLayout(layer.layoutId ?? 'strip', index, count, layer.layoutValues ?? {}, {
        width: comp.width,
        height: comp.height,
        timeSec,
        durationSec: shot.durationSec,
        cardAspect,
      });
      base = {
        x: lt.x + lp.x + (ov?.x ?? 0),
        y: lt.y + lp.y + (ov?.y ?? 0),
        z: lt.z + lp.z + (ov?.z ?? 0),
        rx: lp.rx + (lt.rx + (ov?.rx ?? 0)) * DEG,
        ry: lp.ry + (lt.ry + (ov?.ry ?? 0)) * DEG,
        rz: lp.rz + (lt.rz + (ov?.rz ?? 0)) * DEG,
        scale: lt.scale * lp.scale * (ov?.scale ?? 1),
        scaleX: lp.scaleX,
        scaleY: lp.scaleY,
        alpha: lt.opacity * lp.alpha * (ov?.opacity ?? 1),
        dim: lp.dim,
        bend: lp.bend,
        curl: lp.curl,
      };
    }

    const evalCtx: BehaviorEvalContext = {
      timeSec,
      durationSec: shot.durationSec,
      frame: localFrame,
      fps,
      index,
      count,
      width: comp.width,
      height: comp.height,
      cameraPanRad: shot.camera.pan * DEG,
      cameraTiltRad: shot.camera.tilt * DEG,
    };
    return applyBehaviorStack(base, layer.behaviors, evalCtx);
  }

  /**
   * Renders a live Shot-to-Shot Morph transition, smoothly interpolating
   * paired cards and camera pose across the Morph bridge.
   */
  renderMorph(
    comp: StudioComposition,
    fromShot: StudioShot,
    toShot: StudioShot,
    bridge: StudioMorphBridge,
    progress: number,
    fromFrame: number,
    toFrame: number,
    assets: StudioAssetRef[],
    cameraView: 'active' | 'director',
    bgColor = '#0c0c0f',
    effects?: ActiveEffect[],
    background?: BackgroundSettings,
  ): void {
    if (!this.renderer || this.destroyed) return;
    this.resize(comp.width, comp.height);
    this.applyBackground(bgColor, background);
    if (background) {
      this.dynamicEnv.update(this.renderer, this.scene, background);
    }

    const interpCam = interpolateMorphCamera(fromShot.camera, toShot.camera, progress, bridge.easing);
    const virtualShot: StudioShot = { ...fromShot, camera: interpCam };
    this.syncLighting(progress < 0.5 ? fromShot : toShot);
    this.syncCamera(virtualShot, progress * bridge.durationSec, cameraView);

    const fromArr = fromShot.layers.find((l) => l.visible && l.kind === 'card-array');
    const toArr = toShot.layers.find((l) => l.visible && l.kind === 'card-array');

    if (!fromArr || !toArr) {
      this.render(comp, progress < 0.5 ? fromShot : toShot, progress < 0.5 ? fromFrame : toFrame, assets, cameraView, bgColor, effects, background);
      return;
    }

    const fromCount = Math.max(1, fromArr.cardCount ?? 8);
    const toCount = Math.max(1, toArr.cardCount ?? 8);
    const count = Math.max(fromCount, toCount);
    const usedKeys = new Set<string>();
    const visibleAssets = assets.filter((a) => a.visible !== false && a.url);
    const cardW = SPRITE_BASE * 0.8;
    const cardH = SPRITE_BASE;

    for (let i = 0; i < count; i++) {
      const key = `morph:${bridge.id}:${i}`;
      usedKeys.add(key);
      const fromPose = this.sampleCardPose(comp, fromShot, fromArr, i % fromCount, fromCount, fromFrame);
      const toPose = this.sampleCardPose(comp, toShot, toArr, i % toCount, toCount, toFrame);
      const morphed = interpolateMorphPose(fromPose, toPose, progress, i, count, bridge);
      const env = Math.sin(progress * Math.PI);
      const dir = bridge.direction ?? 'left';
      const dirX = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      const dirY = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;

      if (bridge.style === 'dip') {
        morphed.alpha *= Math.abs(progress * 2 - 1);
      } else if (bridge.style === 'crossfade') {
        morphed.alpha *= 1 - env * 0.35;
      } else if (bridge.style === 'slide' || bridge.style === 'push') {
        morphed.x += dirX * env * comp.width * 0.55;
        morphed.y += dirY * env * comp.height * 0.55;
      } else if (bridge.style === 'whip') {
        morphed.x += (dirX || -1) * env * comp.width * 0.85;
        morphed.y += dirY * env * comp.height * 0.85;
        morphed.rz += env * 0.25;
      } else if (bridge.style === 'zoom') {
        morphed.scale *= 1 + env * 0.9;
      } else if (bridge.style === 'iris') {
        morphed.scale *= Math.max(0.05, Math.abs(progress * 2 - 1));
      } else if (bridge.style === 'blur') {
        morphed.z -= env * 320;
        morphed.alpha *= 1 - env * 0.45;
      } else if (bridge.style === 'wipe') {
        const edge = progress * 1.2 - (i / Math.max(1, count)) * 0.2;
        morphed.alpha *= Math.max(0.15, Math.min(1, 1 - Math.sin(Math.max(0, Math.min(1, edge)) * Math.PI) * 0.5));
      }

      if (bridge.trajectory === 'arc') {
        morphed.y += env * 140;
      } else if (bridge.trajectory === 'spiral') {
        const ang = progress * Math.PI * 2 + i * 0.4;
        morphed.x += Math.cos(ang) * 110 * env;
        morphed.z += Math.sin(ang) * 110 * env;
      }

      const matCfg = progress < 0.5 ? fromArr.material : toArr.material;
      const matId: CardMaterialId = matCfg?.id ?? 'none';
      const entry = this.ensureEntry(key, matId);
      entry.mesh.userData = { layerId: toArr.id, cardIndex: i };

      const asset = visibleAssets[i % Math.max(1, visibleAssets.length)];
      const loaded = asset ? this.getTextureForUrl(asset.url) : null;
      const tex = loaded?.tex ?? this.getPlaceholder(`ph_${i}`, String(i + 1));
      this.applyMeshVisuals(entry, morphed, cardW, cardH, tex, progress * bridge.durationSec, matCfg, false);
    }

    for (const [key, entry] of this.entries) {
      if (!usedKeys.has(key)) {
        this.worldGroup.remove(entry.mesh);
        (entry.mesh.material as THREE.Material).dispose();
        entry.canvasTex?.dispose();
        this.entries.delete(key);
      }
    }

    this.presentFrame(virtualShot, cameraView, progress * bridge.durationSec, effects);
  }

  hitTest(ndcX: number, ndcY: number): StudioHitResult | null {
    if (!this.renderer || this.destroyed) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const meshes: THREE.Object3D[] = [];
    for (const entry of this.entries.values()) {
      if (entry.mesh.visible) meshes.push(entry.mesh);
    }
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const hit = hits[0];
    const data = hit.object.userData as { layerId?: string; cardIndex?: number | null } | undefined;
    if (!data?.layerId) return null;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const planarDist = Math.max(40, hit.point.clone().sub(this.camera.position).dot(camDir));
    return { layerId: data.layerId, cardIndex: data.cardIndex ?? null, distance: Math.round(planarDist) };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    disposeThreeMaterials(this.fxMaterials);
    this.loadingUrls.clear();
    this.gizmo?.dispose();
    this.gizmo = null;
    this.gizmoHelper = null;
    this.dofPass?.dispose();
    this.dofPass = null;
    this.fxTargetA?.dispose();
    this.fxTargetA = null;
    this.fxTargetB?.dispose();
    this.fxTargetB = null;
    this.fxRawTarget?.dispose();
    this.fxRawTarget = null;
    this.fxQuad?.geometry.dispose();
    this.fxQuad = null;
    this.fxOutputMat?.dispose();
    this.fxOutputMat = null;
    this.bgGradTex?.dispose();
    this.bgGradTex = null;
    this.bgGradCanvas = null;
    for (const m of this.maskTexCache.values()) m.tex?.dispose();
    this.maskTexCache.clear();
    for (const entry of this.entries.values()) {
      this.worldGroup.remove(entry.mesh);
      (entry.mesh.material as THREE.Material).dispose();
      entry.canvasTex?.dispose();
    }
    this.entries.clear();
    for (const item of this.texCache.values()) item.tex.dispose();
    this.texCache.clear();
    for (const ph of this.placeholders.values()) ph.dispose();
    this.placeholders.clear();
    if (this.floorReflector) {
      this.floorReflector.geometry.dispose();
      (this.floorReflector.material as THREE.Material).dispose();
      this.floorReflector.dispose();
      this.floorReflector = null;
    }
    if (this.floorMesh) {
      this.floorMesh.geometry.dispose();
      (this.floorMesh.material as THREE.Material).dispose();
      this.floorMesh = null;
    }
    this.planeGeo.dispose();
    this.dynamicEnv.dispose();
    this.particles3d.dispose();
    this.studioParticles.dispose();
    this.depthOverrideMat.dispose();
    this.alphaOverrideMat.dispose();
    this.shotCamHelper?.dispose();
    this.shotCamHelper = null;
    if (this.lightGuideOrb) {
      this.lightGuideOrb.geometry.dispose();
      (this.lightGuideOrb.material as THREE.Material).dispose();
      this.lightGuideOrb = null;
    }
    if (this.lightGuideLine) {
      this.lightGuideLine.geometry.dispose();
      (this.lightGuideLine.material as THREE.Material).dispose();
      this.lightGuideLine = null;
    }
    const disposeObjectTree = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            if (!m) continue;
            for (const v of Object.values(m as unknown as Record<string, unknown>)) {
              if (v instanceof THREE.Texture) v.dispose();
            }
            m.dispose();
          }
        }
      });
    };
    for (const grp of this.activePropNodes.values()) {
      this.worldGroup.remove(grp);
      disposeObjectTree(grp);
    }
    this.activePropNodes.clear();
    for (const grp of this.propCache.values()) {
      disposeObjectTree(grp);
    }
    this.propCache.clear();
    this.renderer?.dispose();
    this.renderer = null;
  }

  private syncProp3d(
    layerId: string,
    url: string,
    lt: { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number; opacity: number },
    behaviors: StudioLayer['behaviors'],
    evalCtx: BehaviorEvalContext,
  ): void {
    let grp = this.activePropNodes.get(layerId);
    if (grp && grp.userData.propUrl !== url) {
      this.worldGroup.remove(grp);
      this.activePropNodes.delete(layerId);
      grp = undefined;
    }
    if (!grp) {
      const cached = this.propCache.get(url);
      if (cached) {
        grp = cached.clone();
        grp.userData.propUrl = url;
        this.activePropNodes.set(layerId, grp);
        this.worldGroup.add(grp);
      } else if (!this.loadingProps.has(url)) {
        this.loadingProps.add(url);
        this.gltfLoader.load(
          url,
          (gltf) => {
            this.loadingProps.delete(url);
            if (this.destroyed) return;
            const root = gltf.scene;
            const box = new THREE.Box3().setFromObject(root);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(0.001, size.x, size.y, size.z);
            const norm = 320 / maxDim;
            const center = box.getCenter(new THREE.Vector3());
            root.scale.setScalar(norm);
            root.position.set(-center.x * norm, -center.y * norm, -center.z * norm);
            const holder = new THREE.Group();
            holder.add(root);
            this.propCache.set(url, holder);
            this.onDirty?.();
          },
          undefined,
          () => {
            this.loadingProps.delete(url);
          },
        );
        return;
      } else {
        return;
      }
    }

    const pose = applyBehaviorStack(
      {
        x: lt.x,
        y: lt.y,
        z: lt.z,
        rx: lt.rx * DEG,
        ry: lt.ry * DEG,
        rz: lt.rz * DEG,
        scale: lt.scale,
        scaleX: 1,
        scaleY: 1,
        alpha: lt.opacity,
        dim: 0,
        bend: 0,
        curl: 0,
      },
      behaviors,
      evalCtx,
    );
    grp.visible = pose.alpha > 0.01;
    grp.position.set(pose.x, -pose.y, pose.z);
    grp.rotation.set(pose.rx, pose.ry, pose.rz);
    grp.scale.setScalar(Math.max(0.01, pose.scale));
  }
}
