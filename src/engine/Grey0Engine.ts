import {
  AmbientLight,
  DirectionalLight,
  Group,
  Mesh,
  Material,
  Object3D,
  Texture,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { Grey0AssetManager } from './assets/AssetManager';
import { GREY0_ENGINE_DEFAULTS } from './constants';
import { Grey0GeometryPool } from './geometry/GeometryPool';
import type { Grey0Frame, Grey0RenderContext, Grey0ResourceCounts, Grey0Viewport } from './ir/types';
import { Grey0Composer, type Grey0ComposerDiagnostics } from './postfx/Grey0Composer';
import { Grey0MaterialRegistry, validateGrey0Material, type Grey0CustomMaterialPreset, type Grey0MaterialCompileResult, type Grey0MaterialParameters } from './materials/MaterialRegistry';
import { GREY0_SURFACE_CATALOG, GREY0_VOLUMETRIC_KINDS, type Grey0MaterialKind } from './materials/surfaceCatalog';
import { createGrey0UnwovenMaterial } from './materials/unwovenRibbon';
import { isGrey0VolumetricKind } from './materials/volumetricHolo';
import { createGrey0TextGlyphTexture, layoutGrey0KineticTextUnits, layoutGrey0TextGlyphs, updateGrey0KineticText, type Grey0TextStyle } from './geometry/textGeometry';
import type { KineticSettings } from '@/lib/tracks';
import { GREY0_DEFAULT_PARTICLE_CONFIG, type Grey0ParticleEmitterConfig, type Grey0ParticleSystem } from './geometry/proceduralMeshes';
import {
  bakeGrey0PaperSync,
  createGrey0ClothMaterial,
  createGrey0FlagGeometry,
  createGrey0PaperGeometry,
  createGrey0PaperMaterial,
  crumpleKeyIntensity,
  crumpleRoughness,
  getGrey0ClothGeometry,
  paperBackMaterialCode,
  PAPER_LIGHT_DIR,
  updateGrey0FlagWaveGeometry,
  updateGrey0PaperGeometry,
} from './modifiers/physicsDriver';

export class Grey0Engine {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly raycaster = new Raycaster();
  private readonly camera = new PerspectiveCamera(
    GREY0_ENGINE_DEFAULTS.cameraFieldOfView,
    1,
    0.002,
    100,
  );
  private readonly assetManager = new Grey0AssetManager();
  private readonly geometryPool = new Grey0GeometryPool();
  private readonly materialRegistry = new Grey0MaterialRegistry();
  private readonly composer: Grey0Composer;
  private readonly glassScene = new Scene();
  private readonly ambientLight: AmbientLight;
  private readonly keyLight: DirectionalLight;
  private activeLightingPreset: 'softbox' | 'twilight' | 'warm' = 'softbox';
  private readonly frameNodes = new Map<string, Object3D>();
  private readonly frameParticleSystems = new Map<string, Grey0ParticleSystem>();
  private readonly pendingFrameModels = new Set<string>();
  private readonly nodeTextures = new Map<string, import('three').Texture>();
  private frameActive = false;
  private frameTexture: ReturnType<Grey0AssetManager['createCardTexture']> | null = null;
  private viewport: Grey0Viewport;
  private disposed = false;
  private initialized = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GREY0_ENGINE_DEFAULTS.pixelRatioLimit));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.composer = new Grey0Composer(this.renderer);

    const width = Math.max(1, canvas.clientWidth || canvas.width || 1);
    const height = Math.max(1, canvas.clientHeight || canvas.height || 1);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, GREY0_ENGINE_DEFAULTS.pixelRatioLimit);
    this.viewport = { width, height, pixelRatio, aspect: width / height };
    this.camera.position.set(0, 0, GREY0_ENGINE_DEFAULTS.cameraDistance);
    this.camera.lookAt(0, 0, 0);
    this.ambientLight = new AmbientLight(0xffffff, 2.2);
    this.scene.add(this.ambientLight);
    this.keyLight = new DirectionalLight(0xffffff, 3.2);
    this.keyLight.position.set(-2.5, 3.5, 5);
    this.keyLight.castShadow = true;
    this.scene.add(this.keyLight);
    this.glassScene.add(new AmbientLight(0xffffff, 1));
    this.resize(width, height, pixelRatio);
  }

  setLightingPreset(preset: 'softbox' | 'twilight' | 'warm'): void {
    this.assertActive();
    if (this.activeLightingPreset === preset) return;
    this.activeLightingPreset = preset;
    if (preset === 'twilight') {
      this.ambientLight.color.setHex(0x8aa4ff);
      this.ambientLight.intensity = 1.6;
      this.keyLight.color.setHex(0xc8d8ff);
      this.keyLight.intensity = 2.6;
      this.keyLight.position.set(3.2, 2.8, 4.0);
    } else if (preset === 'warm') {
      this.ambientLight.color.setHex(0xffe4c4);
      this.ambientLight.intensity = 2.0;
      this.keyLight.color.setHex(0xffc988);
      this.keyLight.intensity = 3.4;
      this.keyLight.position.set(-3.0, 3.0, 4.5);
    } else {
      this.ambientLight.color.setHex(0xffffff);
      this.ambientLight.intensity = 2.2;
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = 3.2;
      this.keyLight.position.set(-2.5, 3.5, 5);
    }
  }

  async initialize(): Promise<void> {
    this.assertActive();
    if (this.initialized) return;
    const texture = this.assetManager.createCardTexture();
    this.scene.add(this.geometryPool.createTexturedCard(texture));
    const glassCard = this.geometryPool.createCard(
      this.composer.createLiquidGlassMaterial(),
      'Grey0 liquid glass card',
      false,
    );
    glassCard.position.set(0.24, -0.06, 0.12);
    glassCard.scale.setScalar(0.62);
    this.glassScene.add(glassCard);
    this.initialized = true;
  }

  renderAt(context: Grey0RenderContext): void {
    this.assertActive();
    if (!this.initialized) throw new Error('Grey0Engine.initialize() must complete before rendering.');
    if (!Number.isFinite(context.timeSec)) throw new Error('Grey0 render time must be a finite number.');
    if (context.frame) this.applyFrame(context.frame);
    else if (this.frameActive) {
      this.frameActive = false;
      this.composer.setBackground(GREY0_ENGINE_DEFAULTS.backgroundColor, 0);
    }
    const card = this.scene.getObjectByName('Grey0 textured extruded card');
    const glassCard = this.glassScene.getObjectByName('Grey0 liquid glass card');
    if (card) card.visible = !this.frameActive;
    if (glassCard) glassCard.visible = !this.frameActive;
    if (!this.frameActive) {
      if (card) card.rotation.y = context.timeSec * 0.37;
      if (glassCard) glassCard.rotation.y = -context.timeSec * 0.19;
    }
    this.composer.render(
      this.scene,
      this.glassScene,
      this.camera,
      context.timeSec,
      context.frame,
      (assetId) => this.nodeTextures.get(assetId),
    );
  }

  async loadModel(url: string): Promise<Object3D> {
    this.assertActive();
    const model = await this.assetManager.loadGrey0Model(url);
    this.assertActive();
    model.name = `Grey0 model: ${url.split('/').pop() ?? 'asset'}`;
    this.scene.add(model);
    return model;
  }

  async loadTexture(url: string, colorSpace: 'srgb' | 'linear' = 'srgb') {
    this.assertActive();
    return this.assetManager.loadGrey0Texture(url, colorSpace);
  }

  async loadVolume(url: string) {
    this.assertActive();
    return this.assetManager.loadGrey0Volume(url);
  }

  createMaterial(kind: Grey0MaterialKind, parameters: Grey0MaterialParameters = {}): Material {
    this.assertActive();
    if (kind === 'grey0-custom-glsl') throw new Error('Use createValidatedCustomMaterial for user GLSL.');
    return this.materialRegistry.create(kind, parameters);
  }

  async validateMaterial(material: Material): Promise<Grey0MaterialCompileResult> {
    this.assertActive();
    return validateGrey0Material(this.renderer, material);
  }

  async createValidatedCustomMaterial(preset: Grey0CustomMaterialPreset): Promise<Grey0MaterialCompileResult> {
    this.assertActive();
    return this.materialRegistry.createValidatedCustom(this.renderer, preset);
  }

  createSurfaceCard(kind: Exclude<Grey0MaterialKind, 'grey0-custom-glsl'>, parameters: Grey0MaterialParameters = {}, name: string = kind): Mesh {
    this.assertActive();
    const material = this.materialRegistry.create(kind, parameters);
    const card = this.geometryPool.createCard(material, `Grey0 ${name}`);
    this.scene.add(card);
    return card;
  }

  createCrystal(size = 1.2, thickness = 0.24, kind: Grey0MaterialKind = 'grey0-holographic-foil'): Mesh {
    this.assertActive();
    const material = kind === 'grey0-custom-glsl'
      ? this.materialRegistry.create('grey0-paper-pbr')
      : this.materialRegistry.create(kind, { intensity: 0.85, scale: 0.6 });
    const crystal = this.geometryPool.createGrey0CrystalMesh(material, size, thickness);
    this.scene.add(crystal);
    return crystal;
  }

  createRibbon(threads = 16, segments = 24, materialKind: Grey0MaterialKind = 'grey0-holographic-foil'): Mesh {
    this.assertActive();
    const material = materialKind === 'grey0-custom-glsl'
      ? this.materialRegistry.create('grey0-paper-pbr')
      : this.materialRegistry.create(materialKind, { intensity: 0.8, scale: 0.6 });
    const ribbon = this.geometryPool.createGrey0RibbonMesh(material, threads, segments);
    this.scene.add(ribbon);
    return ribbon;
  }

  createParticles(config: Grey0ParticleEmitterConfig = GREY0_DEFAULT_PARTICLE_CONFIG): Grey0ParticleSystem {
    this.assertActive();
    const particles = this.geometryPool.createGrey0ParticleSystem(Math.max(1, config.count), config.color);
    particles.update(0, config);
    this.scene.add(particles.mesh);
    return particles;
  }

  createKineticText(
    text: string,
    style: Grey0TextStyle = {},
    animation: string | KineticSettings = 'charWave',
    pxToWorld = 2 / Math.max(1, this.viewport.height),
  ): Group {
    this.assertActive();
    const group = new Group();
    group.name = 'Grey0 kinetic text';
    group.userData.grey0FontSize = style.fontSize ?? 48;
    group.userData.grey0Color = style.color ?? '#ffffff';
    group.userData.grey0PxToWorld = pxToWorld;

    if (typeof animation === 'object' && animation !== null) {
      const layout = layoutGrey0KineticTextUnits(
        text,
        style,
        animation.mode ?? 'none',
        animation.order ?? 'ltr',
        pxToWorld,
      );
      for (const glyph of layout) {
        const texture = this.assetManager.adoptGrey0Texture(createGrey0TextGlyphTexture(glyph.character, style));
        const mesh = this.geometryPool.createGrey0TextGlyphMesh(texture, glyph.width, glyph.height);
        mesh.position.set(glyph.x, glyph.y ?? 0, 0);
        mesh.userData.grey0RestX = glyph.x;
        mesh.userData.grey0RestY = glyph.y ?? 0;
        mesh.userData.grey0Unit = glyph.unit;
        mesh.renderOrder = glyph.index + 1;
        group.add(mesh);
      }
      group.userData.grey0Animation = animation;
      this.scene.add(group);
      updateGrey0KineticText(group, 0, animation, pxToWorld, style.color ?? '#ffffff');
      return group;
    }

    const width = Math.max(0.5, Array.from(text).length * 0.42);
    const height = Math.max(0.12, (style.fontSize ?? 48) / 100);
    const layout = layoutGrey0TextGlyphs(text, width, height);
    for (const glyph of layout) {
      const texture = this.assetManager.adoptGrey0Texture(createGrey0TextGlyphTexture(glyph.character, style));
      const mesh = this.geometryPool.createGrey0TextGlyphMesh(texture, glyph.width, glyph.height);
      mesh.position.x = glyph.x;
      mesh.userData.grey0RestX = glyph.x;
      mesh.userData.grey0RestY = 0;
      mesh.renderOrder = glyph.index + 1;
      group.add(mesh);
    }
    group.userData.grey0Animation = animation;
    this.scene.add(group);
    updateGrey0KineticText(group, 0, animation, pxToWorld, style.color ?? '#ffffff');
    return group;
  }

  updateKineticText(group: Group, timeSec: number): void {
    const animation = group.userData.grey0Animation;
    if (animation) {
      const pxToWorld = Number(group.userData.grey0PxToWorld ?? 2 / Math.max(1, this.viewport.height));
      const color = String(group.userData.grey0Color ?? '#ffffff');
      updateGrey0KineticText(group, timeSec, animation, pxToWorld, color);
    }
  }

  getSurfaceCatalog() {
    return [
      ...Object.values(GREY0_SURFACE_CATALOG).map(({ id, label, group, needsSubdivision }) => ({ id, label, group, needsSubdivision })),
      ...GREY0_VOLUMETRIC_KINDS.map((id) => ({ id, label: id.replace('grey0-volumetric-', 'Volumetric '), group: 'volumetric' as const, needsSubdivision: false })),
    ];
  }

  registerMaskAsset(id: string, texture: Texture): void {
    this.assertActive();
    this.composer.registerMask(id, this.assetManager.adoptGrey0Texture(texture));
  }

  setNodeTexture(assetId: string, texture: Texture): void {
    this.assertActive();
    this.nodeTextures.set(assetId, this.assetManager.adoptGrey0Texture(texture));
  }

  setBackgroundImage(texture: Texture | null): void {
    this.assertActive();
    this.composer.setBackgroundImage(texture ? this.assetManager.adoptGrey0Texture(texture) : null);
  }

  private applyFrame(frame: Grey0Frame): void {
    this.frameActive = true;
    if (frame.lightingPreset) {
      this.setLightingPreset(frame.lightingPreset);
    }
    if (frame.lighting) {
      const l = frame.lighting;
      if (l.studio === 'warm') this.setLightingPreset('warm');
      else if (l.studio === 'contrast') this.setLightingPreset('twilight');
      else if (l.studio === 'soft' || l.studio === 'bright') this.setLightingPreset('softbox');
      if (l.keyPosition) this.keyLight.position.set(l.keyPosition[0], l.keyPosition[1], l.keyPosition[2]);
      if (typeof l.keyIntensity === 'number') this.keyLight.intensity = l.keyIntensity;
      if (typeof l.ambientIntensity === 'number') this.ambientLight.intensity = l.ambientIntensity;
      if (typeof l.exposure === 'number') this.renderer.toneMappingExposure = l.exposure;
    }
    this.composer.setBackgroundFrame(frame.background);
    this.camera.fov = (frame.camera.fovRadians * 180) / Math.PI;
    this.camera.aspect = frame.viewport.aspect;
    this.camera.position.fromArray(frame.camera.position);
    this.camera.lookAt(...frame.camera.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
    const grey0DepthOrder = new Map(
      frame.nodes
        .filter((node) => node.kind === 'card')
        .map((node) => ({
          id: node.id,
          depth: new Vector3(...node.transform.position)
            .applyMatrix4(this.camera.matrixWorldInverse).z + Number(node.material.parameters.zBias ?? 0),
        }))
        .sort((left, right) => left.depth - right.depth)
        .map((entry, index) => [entry.id, index] as const),
    );
    const texture = this.frameTexture ?? (this.frameTexture = this.assetManager.createCardTexture());
    const activeIds = new Set<string>();
    for (const node of frame.nodes) {
      activeIds.add(node.id);
      const textGeomKey = node.kind === 'text'
        ? `|${node.material.parameters.text ?? ''}|${node.material.parameters.fontFamily ?? ''}|${node.material.parameters.fontSize ?? ''}|${node.material.parameters.lineHeight ?? ''}|${node.material.parameters.letterSpacing ?? ''}|${node.material.parameters.color ?? ''}|${node.material.parameters.align ?? ''}|${node.material.parameters.fontWeight ?? ''}|${node.material.parameters.kineticJson ?? ''}`
        : '';
      const geomKey = `${node.kind}|${node.material.id}|${node.assetId ?? ''}|${node.geometry.width}|${node.geometry.height}|${node.geometry.depth}|${node.geometry.radius}|${(node.geometry.bend ?? 0).toFixed(4)}|${(node.geometry.bendY ?? 0).toFixed(4)}|${(node.geometry.curl ?? 0).toFixed(3)}|${(node.geometry.cornerPeel ?? 0).toFixed(3)}|${(node.geometry.peelAngle ?? 0).toFixed(3)}|${(node.geometry.peelDirection ?? 0).toFixed(1)}|${(node.geometry.peelSoftness ?? 0).toFixed(2)}|${node.geometry.stickerPeelFront !== undefined ? node.geometry.stickerPeelFront.toFixed(3) : ''}|${(node.geometry.stickerCurlRadius ?? 0).toFixed(3)}|${node.geometry.taper ? `${node.geometry.taper.edge}:${node.geometry.taper.ratio.toFixed(3)}` : ''}${textGeomKey}`;
      let object = this.frameNodes.get(node.id);
      if (object && object.userData.grey0GeomKey !== geomKey) {
        object.parent?.remove(object);
        this.frameNodes.delete(node.id);
        this.frameParticleSystems.delete(node.id);
        object = undefined;
      }
      if (!object) {
        if (node.kind === 'card') {
          const materialId = node.material.id || 'grey0-optical-card';
          if (materialId === 'grey0-liquid-glass') {
            const glassCard = this.geometryPool.createCard(this.composer.createLiquidGlassMaterial(), node.id, false);
            this.glassScene.add(glassCard);
            object = glassCard;
          } else if (materialId !== 'grey0-optical-card' && (materialId in GREY0_SURFACE_CATALOG || isGrey0VolumetricKind(materialId))) {
            const surfaceMaterial = this.materialRegistry.create(
              materialId as Exclude<Grey0MaterialKind, 'grey0-custom-glsl'>,
              node.material.parameters,
            );
            const surfaceCard = this.geometryPool.createCard(surfaceMaterial, node.id);
            this.scene.add(surfaceCard);
            object = surfaceCard;
          } else {
            const nodeTexture = (node.assetId && this.nodeTextures.get(node.assetId)) || texture;
            const card = this.geometryPool.createTexturedCard(nodeTexture, node.geometry);
            card.name = node.id;
            this.scene.add(card);
            object = card;
          }
        } else if (node.kind === 'mesh') {
          const materialId = (node.material.id && (node.material.id in GREY0_SURFACE_CATALOG || isGrey0VolumetricKind(node.material.id))
            ? node.material.id
            : 'grey0-holographic-foil') as Exclude<Grey0MaterialKind, 'grey0-custom-glsl'>;
          if (node.assetId === 'grey0-voxel-rose') {
            const rose = this.geometryPool.createGrey0VoxelRoseMesh(
              this.materialRegistry.create(materialId, node.material.parameters),
              node.geometry.width || 0.48,
              node.geometry.depth || 0.08,
            );
            rose.name = node.id;
            this.scene.add(rose);
            object = rose;
          } else if (node.assetId === 'crystal' || node.assetId === 'grey0-crystal') {
            const crystal = this.geometryPool.createGrey0CrystalMesh(
              this.materialRegistry.create(materialId, node.material.parameters),
              node.geometry.width || 1.2,
              node.geometry.depth || 0.24,
            );
            crystal.name = node.id;
            this.scene.add(crystal);
            object = crystal;
          } else if (node.assetId === 'ribbon' || node.assetId === 'grey0-ribbon') {
            if (node.material.id === 'grey0-unwoven') {
              const imgId = typeof node.material.parameters.imageAssetId === 'string' ? node.material.parameters.imageAssetId : '';
              const unwovenTex = (imgId && this.nodeTextures.get(imgId)) || texture;
              const unwovenMat = createGrey0UnwovenMaterial(
                unwovenTex,
                Number(node.material.parameters.cardWidthPx ?? 330),
                Number(node.material.parameters.cardHeightPx ?? 440),
              );
              const ribbon = this.geometryPool.createGrey0RibbonMesh(
                unwovenMat,
                Number(node.material.parameters.threads ?? 26),
                Number(node.material.parameters.segments ?? 20),
                node.geometry.width || 0.6,
                node.geometry.height || 0.8,
              );
              ribbon.name = node.id;
              this.scene.add(ribbon);
              object = ribbon;
            } else {
              const ribbon = this.geometryPool.createGrey0RibbonMesh(
                this.materialRegistry.create(materialId, node.material.parameters),
              );
              ribbon.name = node.id;
              this.scene.add(ribbon);
              object = ribbon;
            }
          } else if (node.assetId && /\.(glb|gltf)$/i.test(node.assetId) && !this.pendingFrameModels.has(node.id)) {
            this.pendingFrameModels.add(node.id);
            void this.assetManager.loadGrey0Model(node.assetId).then((model) => {
              this.pendingFrameModels.delete(node.id);
              if (this.disposed) return;
              model.name = node.id;
              model.position.fromArray(node.transform.position);
              model.quaternion.fromArray(node.transform.rotation);
              model.scale.fromArray(node.transform.scale);
              this.scene.add(model);
              this.frameNodes.set(node.id, model);
            }).catch((error) => {
              this.pendingFrameModels.delete(node.id);
              frame.diagnostics.push(`Failed to load model ${node.assetId}: ${error instanceof Error ? error.message : String(error)}`);
            });
            continue;
          } else {
            continue;
          }
        } else if (node.kind === 'deformable-sheet') {
          const solver = String(node.material.parameters.solver ?? node.assetId ?? 'paper-pbd');
          const sheetTexture = (node.assetId && this.nodeTextures.get(node.assetId)) || texture;
          if (solver === 'cloth') {
            const clothMat = createGrey0ClothMaterial();
            clothMat.uniforms.uMap.value = sheetTexture;
            const clothMesh = this.geometryPool.createTrackedMesh(getGrey0ClothGeometry(), clothMat, node.id, false);
            clothMesh.scale.set(node.geometry.width || 1.25, node.geometry.height || 1.65, 1);
            this.scene.add(clothMesh);
            object = clothMesh;
          } else if (solver === 'flag-wave') {
            const flagGeom = createGrey0FlagGeometry(node.geometry.width || 1.6, node.geometry.height || 1.1);
            const materialId = (node.material.id && (node.material.id in GREY0_SURFACE_CATALOG || isGrey0VolumetricKind(node.material.id))
              ? node.material.id
              : 'grey0-paper-pbr') as Exclude<Grey0MaterialKind, 'grey0-custom-glsl'>;
            const flagMat = this.materialRegistry.create(materialId, { ...node.material.parameters, map: sheetTexture });
            const flagMesh = this.geometryPool.createTrackedMesh(flagGeom, flagMat, node.id, true);
            this.scene.add(flagMesh);
            object = flagMesh;
          } else {
            const aspect = (node.geometry.width || 1.25) / Math.max(0.1, node.geometry.height || 1.65);
            const bake = bakeGrey0PaperSync({
              aspect,
              density: Number(node.material.parameters.density ?? 10),
              sharpness: Number(node.material.parameters.sharpness ?? 0.55),
              variants: Number(node.material.parameters.variants ?? 1),
            });
            const paperGeom = createGrey0PaperGeometry(bake, node.geometry.width || 1.25, node.geometry.height || 1.65);
            const paperMat = createGrey0PaperMaterial();
            const paperMesh = this.geometryPool.createTrackedMesh(paperGeom, paperMat, node.id, false);
            paperMesh.userData.grey0PaperBake = bake;
            this.scene.add(paperMesh);
            object = paperMesh;
          }
        } else if (node.kind === 'text') {
          const textValue = String(node.material.parameters.text ?? node.assetId ?? 'GREY0');
          const kineticJson = typeof node.material.parameters.kineticJson === 'string'
            ? node.material.parameters.kineticJson
            : '';
          let animation: string | KineticSettings = (node.material.parameters.animation as string) ?? 'charWave';
          if (kineticJson) {
            try { animation = JSON.parse(kineticJson) as KineticSettings; } catch { /* fallback */ }
          }
          const pxToWorld = 2 / Math.max(1, frame.viewport.height);
          const group = this.createKineticText(textValue, {
            fontFamily: node.material.parameters.fontFamily as string | undefined,
            fontSize: Number(node.material.parameters.fontSize ?? 48),
            lineHeight: Number(node.material.parameters.lineHeight ?? 120),
            letterSpacing: Number(node.material.parameters.letterSpacing ?? 0),
            color: node.material.parameters.color as string | undefined,
            weight: node.material.parameters.fontWeight as string | number | undefined,
            align: (node.material.parameters.align as 'left' | 'center' | 'right' | undefined) ?? 'center',
          }, animation, pxToWorld);
          group.name = node.id;
          object = group;
        } else if (node.kind === 'particles') {
          const count = Number(node.material.parameters.count ?? GREY0_DEFAULT_PARTICLE_CONFIG.count);
          const color = String(node.material.parameters.color ?? GREY0_DEFAULT_PARTICLE_CONFIG.color);
          const system = this.geometryPool.createGrey0ParticleSystem(Math.max(1, count), color);
          system.mesh.name = node.id;
          this.scene.add(system.mesh);
          this.frameParticleSystems.set(node.id, system);
          object = system.mesh;
        } else {
          continue;
        }
        object.userData.grey0GeomKey = geomKey;
        this.frameNodes.set(node.id, object);
      }
      object.userData.grey0ClickUrl = node.clickUrl;
      object.visible = true;
      object.renderOrder = grey0DepthOrder.get(node.id) ?? 0;
      object.position.fromArray(node.transform.position);
      object.quaternion.fromArray(node.transform.rotation);
      object.scale.fromArray(node.transform.scale);
      object.updateMatrix();
      if (node.kind === 'deformable-sheet' && object instanceof Mesh) {
        const solver = String(node.material.parameters.solver ?? node.assetId ?? 'paper-pbd');
        if (solver === 'cloth') {
          object.scale.set(
            node.transform.scale[0] * (node.geometry.width || 1.25),
            node.transform.scale[1] * (node.geometry.height || 1.65),
            node.transform.scale[2],
          );
          const clothUniforms = (object.material as import('three').ShaderMaterial).uniforms;
          if (clothUniforms) {
            const clothTexture = (node.assetId && this.nodeTextures.get(node.assetId)) || texture;
            if (clothUniforms.uMap) clothUniforms.uMap.value = clothTexture;
            if (clothUniforms.uMapTransform?.value?.set) {
              if (clothTexture.flipY) {
                clothUniforms.uMapTransform.value.identity();
              } else {
                clothUniforms.uMapTransform.value.set(1, 0, 0, 0, -1, 1, 0, 0, 1);
              }
            }
            if (clothUniforms.uTime) clothUniforms.uTime.value = frame.timeSec;
            if (clothUniforms.uSeed) clothUniforms.uSeed.value = Number(node.material.parameters.seed ?? 1);
            if (clothUniforms.uWind) clothUniforms.uWind.value = Number(node.material.parameters.wind ?? 0.75);
            if (clothUniforms.uStiffness) clothUniforms.uStiffness.value = Number(node.material.parameters.stiffness ?? 0.85);
            if (clothUniforms.uCarryLag) clothUniforms.uCarryLag.value = Number(node.material.parameters.carryLag ?? 0.4);
            if (clothUniforms.uDrape) clothUniforms.uDrape.value = Number(node.material.parameters.drape ?? 0.35);
            if (clothUniforms.uFlutter) clothUniforms.uFlutter.value = Number(node.material.parameters.flutter ?? 0.5);
            if (clothUniforms.uFold) clothUniforms.uFold.value = Number(node.material.parameters.fold ?? 0.3);
            if (clothUniforms.uVelocity?.value?.set) {
              clothUniforms.uVelocity.value.set(
                Number(node.material.parameters.velocityX ?? 0),
                Number(node.material.parameters.velocityY ?? 0),
              );
            }
            if (clothUniforms.uWeave) clothUniforms.uWeave.value = Number(node.material.parameters.weave ?? 0.3);
            if (clothUniforms.uSheen) clothUniforms.uSheen.value = Number(node.material.parameters.sheen ?? 0.4);
            if (clothUniforms.uGloss) clothUniforms.uGloss.value = Number(node.material.parameters.gloss ?? 0.25);
            if (clothUniforms.uRadius) clothUniforms.uRadius.value = Number(node.material.parameters.radius ?? 0.04);
            if (clothUniforms.uOpacity) clothUniforms.uOpacity.value = node.opacity;
            if (clothUniforms.uDim) clothUniforms.uDim.value = Number(node.material.parameters.dim ?? 0);
          }
        } else if (solver === 'flag-wave') {
          updateGrey0FlagWaveGeometry(
            object.geometry,
            frame.timeSec,
            {
              seed: Number(node.material.parameters.seed ?? 1),
              windSpeed: Number(node.material.parameters.windSpeed ?? 3.2),
              waveAmp: Number(node.material.parameters.waveAmp ?? 0.16),
              waveFreq: Number(node.material.parameters.waveFreq ?? 5.5),
              flutter: Number(node.material.parameters.flutter ?? 0.05),
            },
            node.geometry.width || 1.6,
            node.geometry.height || 1.1,
          );
        } else if (object.userData.grey0PaperBake) {
          const crumpleAmt = Number(node.material.parameters.crumple ?? 0.65);
          const memoryAmt = Number(node.material.parameters.memory ?? (node.material.parameters.creased ? 0.5 : 0));
          const texAmt = Number(node.material.parameters.texture ?? 0.35);
          const meanIrradiance = updateGrey0PaperGeometry(
            object.geometry,
            object.userData.grey0PaperBake,
            {
              seed: Number(node.material.parameters.seed ?? 0),
              crumple: crumpleAmt,
              memory: memoryAmt,
              sharpness: Number(node.material.parameters.sharpness ?? 0.55),
              texture: texAmt,
              creased: Boolean(node.material.parameters.creased),
            },
            node.geometry.width || 1.25,
            node.geometry.height || 1.65,
          );
          const paperUniforms = (object.material as import('three').ShaderMaterial).uniforms;
          if (paperUniforms) {
            const sheetTexture = (node.assetId && this.nodeTextures.get(node.assetId)) || texture;
            const faces = String(node.material.parameters.faces ?? 'single');
            if (paperUniforms.uMap) paperUniforms.uMap.value = sheetTexture;
            if (paperUniforms.uMapTransform?.value?.set) {
              if (sheetTexture.flipY) {
                paperUniforms.uMapTransform.value.identity();
              } else {
                paperUniforms.uMapTransform.value.set(1, 0, 0, 0, -1, 1, 0, 0, 1);
              }
            }
            if (paperUniforms.uTime) paperUniforms.uTime.value = frame.timeSec;
            if (paperUniforms.uPrintedBack) paperUniforms.uPrintedBack.value = faces === 'double' ? 1 : 0;
            if (paperUniforms.uBackMat) paperUniforms.uBackMat.value = faces === 'material' ? paperBackMaterialCode(String(node.material.parameters.backfaceMaterial ?? '')) : 0;
            if (paperUniforms.uBackface?.value?.set) paperUniforms.uBackface.value.set(String(node.material.parameters.backfaceColor ?? '#ffffff'));
            if (paperUniforms.uLightDir?.value?.copy) paperUniforms.uLightDir.value.copy(PAPER_LIGHT_DIR);
            if (paperUniforms.uKeyIntensity) paperUniforms.uKeyIntensity.value = crumpleKeyIntensity(texAmt);
            if (paperUniforms.uRoughness) paperUniforms.uRoughness.value = crumpleRoughness(texAmt);
            if (paperUniforms.uPaperLighting) paperUniforms.uPaperLighting.value = Math.max(0, Math.min(1, Math.max(crumpleAmt, memoryAmt * 0.6) / 0.15));
            if (paperUniforms.uPaperGain) paperUniforms.uPaperGain.value = meanIrradiance > 1e-4 ? 1 / meanIrradiance : 1;
            if (paperUniforms.uRadius) paperUniforms.uRadius.value = Math.max(0, Math.min(100, Number(node.material.parameters.cornerRadius ?? 0))) / 200;
            if (paperUniforms.uSquircle) paperUniforms.uSquircle.value = node.material.parameters.squircle ? 1 : 0;
            if (paperUniforms.uOpacity) paperUniforms.uOpacity.value = node.opacity;
            if (paperUniforms.uDim) paperUniforms.uDim.value = Number(node.material.parameters.dim ?? 0);
          }
        }
      }
      if (node.kind === 'text' && object instanceof Group) {
        this.updateKineticText(object, frame.timeSec);
      } else if (node.kind === 'particles') {
        const system = this.frameParticleSystems.get(node.id);
        system?.update(frame.timeSec, {
          ...GREY0_DEFAULT_PARTICLE_CONFIG,
          ...(node.material.parameters as Partial<Grey0ParticleEmitterConfig>),
        });
      }
      if (!(object instanceof Mesh)) continue;
      const mesh = object;
      const faceMaterial = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const uniforms = (faceMaterial as import('three').ShaderMaterial).uniforms;
      if (uniforms) {
        if (node.material.id === 'grey0-unwoven') {
          const imgId = typeof node.material.parameters.imageAssetId === 'string' ? node.material.parameters.imageAssetId : '';
          const unwovenTex = (imgId && this.nodeTextures.get(imgId)) || texture;
          if (uniforms.uMap) uniforms.uMap.value = unwovenTex;
          if (uniforms.uFlipY) uniforms.uFlipY.value = unwovenTex.flipY ? 0 : 1;
          if (uniforms.uTime) uniforms.uTime.value = frame.timeSec;
          if (uniforms.uHalfWidth) uniforms.uHalfWidth.value = Number(node.material.parameters.halfWidth ?? 0.75);
          if (uniforms.uZone) uniforms.uZone.value = Number(node.material.parameters.zone ?? 0.2);
          if (uniforms.uStrength) uniforms.uStrength.value = Number(node.material.parameters.strength ?? 1);
          if (uniforms.uWobble) uniforms.uWobble.value = Number(node.material.parameters.wobble ?? 1);
          if (uniforms.uSeed) uniforms.uSeed.value = Number(node.material.parameters.seed ?? 0.731);
          if (uniforms.uPxToWorld) uniforms.uPxToWorld.value = Number(node.material.parameters.pxToWorld ?? 2 / 1080);
          if (uniforms.uCardSize) uniforms.uCardSize.value.set(Number(node.material.parameters.cardWidthPx ?? 330), Number(node.material.parameters.cardHeightPx ?? 440));
          if (uniforms.uRadius) uniforms.uRadius.value = Number(node.material.parameters.radius ?? 18);
          if (uniforms.uBleach) uniforms.uBleach.value = Number(node.material.parameters.bleach ?? 0.8);
          if (uniforms.uBgColor && Array.isArray(node.material.parameters.bgColor)) {
            uniforms.uBgColor.value.set(node.material.parameters.bgColor[0] ?? 1, node.material.parameters.bgColor[1] ?? 1, node.material.parameters.bgColor[2] ?? 1);
          }
          if (uniforms.uOpacity) uniforms.uOpacity.value = node.opacity;
        }
        if (node.assetId) {
          const boundTexture = this.nodeTextures.get(node.assetId);
          if (boundTexture) {
            if (uniforms.uGrey0T0) uniforms.uGrey0T0.value = boundTexture;
            if (uniforms.uGrey0T1) uniforms.uGrey0T1.value = boundTexture;
            if (uniforms.uGrey0T2) uniforms.uGrey0T2.value = boundTexture;
            if (uniforms.uGrey0T3) uniforms.uGrey0T3.value = boundTexture;
          }
        }
        if (uniforms.uGrey0Time) uniforms.uGrey0Time.value = frame.timeSec;
        if (uniforms.uGrey0Size) uniforms.uGrey0Size.value.set(node.geometry.width, node.geometry.height);
        if (uniforms.uGrey0Radius) uniforms.uGrey0Radius.value = node.geometry.radius;
        if (uniforms.uGrey0Opacity) uniforms.uGrey0Opacity.value = node.opacity;
        if (uniforms.uGrey0Blur) uniforms.uGrey0Blur.value = node.material.parameters.blur ?? 0;
        if (uniforms.uGrey0Cam) uniforms.uGrey0Cam.value.copy(this.camera.position);
        if (uniforms.uGrey0Bright) uniforms.uGrey0Bright.value = node.material.parameters.brightness ?? 1;
        if (uniforms.uGrey0Border) uniforms.uGrey0Border.value = node.material.parameters.border ?? 0;
        if (uniforms.uGrey0Shade) uniforms.uGrey0Shade.value = node.material.parameters.shade ?? 0;
        if (uniforms.uGrey0Glare) uniforms.uGrey0Glare.value = node.material.parameters.glare ?? 0;
        if (uniforms.uGrey0GlareP) uniforms.uGrey0GlareP.value = node.material.parameters.glarePhase ?? 0;
        if (uniforms.uGrey0BackMix) uniforms.uGrey0BackMix.value = node.material.parameters.backMix ?? 1;
        if (uniforms.uGrey0BackCol) uniforms.uGrey0BackCol.value = node.material.parameters.backColor ?? [0.1, 0.1, 0.12];
        if (uniforms.uGrey0Tint && Array.isArray(node.material.parameters.tint)) uniforms.uGrey0Tint.value = node.material.parameters.tint;
        if (uniforms.uGrey0TintA) uniforms.uGrey0TintA.value = node.material.parameters.tintAmount ?? 0;
        if (uniforms.uGrey0GlassW) uniforms.uGrey0GlassW.value = node.material.parameters.glassWidth ?? 0;
        if (uniforms.uGrey0GlassR) uniforms.uGrey0GlassR.value = node.material.parameters.glassRefraction ?? 0.5;
        if (uniforms.uGrey0GlassD) uniforms.uGrey0GlassD.value = node.material.parameters.glassDispersion ?? 0.2;
        if (uniforms.uGrey0Weave) uniforms.uGrey0Weave.value = node.material.parameters.weave ?? 0;
        if (uniforms.uGrey0FabricSheen) uniforms.uGrey0FabricSheen.value = node.material.parameters.fabricSheen ?? 0;
        if (uniforms.uGrey0Squircle) uniforms.uGrey0Squircle.value = node.material.parameters.squircle ? 1 : 0;
        if (uniforms.uGrey0StrokeW) uniforms.uGrey0StrokeW.value = Number(node.material.parameters.strokeWidth ?? 0);
        if (uniforms.uGrey0StrokeCol && Array.isArray(node.material.parameters.strokeColor)) {
          uniforms.uGrey0StrokeCol.value = node.material.parameters.strokeColor;
        }
        if (uniforms.uGrey0StrokeA) uniforms.uGrey0StrokeA.value = Number(node.material.parameters.strokeAlpha ?? 1);
        if (uniforms.uGrey0StrokePos) {
          const sp = node.material.parameters.strokePosition;
          uniforms.uGrey0StrokePos.value = sp === 'outside' ? 2 : sp === 'center' ? 1 : 0;
        }
        if (uniforms.uGrey0Mirror) uniforms.uGrey0Mirror.value = node.material.parameters.mirror ? 1 : 0;
        if (uniforms.uGrey0BackHide) uniforms.uGrey0BackHide.value = node.material.parameters.backHide ? 1 : 0;
        if (uniforms.uGrey0MediaGlow) uniforms.uGrey0MediaGlow.value = Number(node.material.parameters.mediaGlow ?? frame.lighting?.mediaGlow ?? 0);
        if (uniforms.uGrey0Crumple) uniforms.uGrey0Crumple.value = node.material.parameters.crumple ?? 0;
      }
      if (Array.isArray(mesh.material)) {
        const sideUniforms = (mesh.material[1] as import('three').ShaderMaterial).uniforms;
        if (sideUniforms?.uGrey0Cam) sideUniforms.uGrey0Cam.value.copy(this.camera.position);
        if (sideUniforms?.uGrey0Bright) sideUniforms.uGrey0Bright.value = node.material.parameters.brightness ?? 1;
        if (sideUniforms?.uGrey0Opacity) sideUniforms.uGrey0Opacity.value = node.opacity;
      }
      const shadow = mesh.getObjectByName('Grey0 contact shadow') as Mesh | undefined;
      const shadowUniforms = shadow && (shadow.material as import('three').ShaderMaterial).uniforms;
      if (shadowUniforms) {
        shadowUniforms.uGrey0Alpha.value = frame.shadow.enabled ? frame.shadow.alpha : 0;
        shadowUniforms.uGrey0Soft.value = frame.shadow.softness;
        shadowUniforms.uGrey0Color.value = frame.shadow.color;
        shadow.position.y = -frame.shadow.offset;
      }
    }
    for (const [id, mesh] of this.frameNodes) if (!activeIds.has(id)) mesh.visible = false;
  }

  resize(width: number, height: number, pixelRatio = this.viewport.pixelRatio): void {
    this.assertActive();
    const safeWidth = Math.max(1, Math.floor(width));
    const safeHeight = Math.max(1, Math.floor(height));
    const safePixelRatio = Math.min(
      GREY0_ENGINE_DEFAULTS.pixelRatioLimit,
      Math.max(0.5, Number.isFinite(pixelRatio) ? pixelRatio : 1),
    );
    this.viewport = {
      width: safeWidth,
      height: safeHeight,
      pixelRatio: safePixelRatio,
      aspect: safeWidth / safeHeight,
    };
    this.renderer.setPixelRatio(safePixelRatio);
    this.renderer.setSize(safeWidth, safeHeight, false);
    this.camera.aspect = safeWidth / safeHeight;
    this.camera.updateProjectionMatrix();
    this.composer.resize(safeWidth, safeHeight);
  }

  getViewport(): Grey0Viewport {
    return { ...this.viewport, aspect: this.camera.aspect };
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  getResourceCounts(): Grey0ResourceCounts {
    const geometryResources = this.geometryPool.getResourceCounts();
    const composerResources = this.composer.getResourceCounts();
    const assetResources = this.assetManager.getResourceCounts();
    return {
      geometries: geometryResources.geometries + composerResources.geometries + assetResources.geometries,
      textures: assetResources.textures + composerResources.textures,
      materials: geometryResources.materials + composerResources.materials + assetResources.materials,
    };
  }

  pickNode(ndcX: number, ndcY: number): { id: string; clickUrl?: string; distance?: number } | null {
    this.assertActive();
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(new Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObjects([...this.scene.children, ...this.glassScene.children], true);
    for (const hit of hits) {
      let cur: Object3D | null = hit.object;
      while (cur) {
        if (cur.name && cur.name.startsWith('grey0-')) {
          return {
            id: cur.name,
            clickUrl: typeof cur.userData.grey0ClickUrl === 'string' ? cur.userData.grey0ClickUrl : undefined,
            distance: hit.distance,
          };
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  pickDepth(ndcX: number, ndcY: number): number | null {
    this.assertActive();
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(new Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObjects([...this.scene.children, ...this.glassScene.children], true);
    return hits.length > 0 ? hits[0].distance : null;
  }

  getComposerDiagnostics(): Grey0ComposerDiagnostics {
    return this.composer.getDiagnostics();
  }

  readCanvasPixel(x: number, y: number): [number, number, number, number] {
    return this.composer.readCanvasPixel(x, y);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.clear();
    this.glassScene.clear();
    this.frameNodes.clear();
    this.frameParticleSystems.clear();
    this.pendingFrameModels.clear();
    this.nodeTextures.clear();
    this.geometryPool.dispose();
    this.assetManager.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('Grey0Engine has been disposed.');
  }
}
