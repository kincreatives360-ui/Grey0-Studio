import * as THREE from 'three';
import type { BackgroundSettings } from '@/store/sceneTypes';

/**
 * Generates a dynamic PMREM environment map from the active scene background
 * (solid color or gradient) with soft studio rim highlights so metallic,
 * chrome, mercury, and glass card materials reflect actual scene colors.
 */
export class DynamicSceneEnvironment {
  private pmrem: THREE.PMREMGenerator | null = null;
  private currentKey = '';
  private envRT: THREE.WebGLRenderTarget | null = null;
  private canvas: HTMLCanvasElement | null = null;

  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, bg: BackgroundSettings): void {
    const key = JSON.stringify([
      bg.source,
      bg.color,
      bg.gradient,
      bg.gradientSpec?.shape ?? '',
      bg.gradientSpec?.angle ?? 0,
      bg.gradientSpec?.stops?.map((s) => `${s.color}:${s.position}`).join(',') ?? '',
    ]);
    if (key === this.currentKey && this.envRT) {
      if (scene.environment !== this.envRT.texture) {
        scene.environment = this.envRT.texture;
      }
      return;
    }
    this.currentKey = key;

    if (!this.pmrem) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.pmrem.compileEquirectangularShader();
    }
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = 256;
      this.canvas.height = 128;
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const stops = bg.gradientSpec?.stops;
    if (bg.gradient && stops && stops.length >= 2) {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      for (const s of stops) {
        grad.addColorStop(Math.max(0, Math.min(1, s.position)), s.color);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = bg.source === 'transparent' ? '#1c1d24' : bg.color || '#14151c';
      ctx.fillRect(0, 0, w, h);
    }

    // Add subtle studio overhead softbox + horizon bounce for crisp speculars
    const topLight = ctx.createRadialGradient(w * 0.5, h * 0.16, 4, w * 0.5, h * 0.16, h * 0.45);
    topLight.addColorStop(0, 'rgba(255,255,255,0.85)');
    topLight.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = topLight;
    ctx.fillRect(0, 0, w, h);

    const rimLight = ctx.createRadialGradient(w * 0.82, h * 0.42, 4, w * 0.82, h * 0.42, h * 0.35);
    rimLight.addColorStop(0, 'rgba(220,235,255,0.55)');
    rimLight.addColorStop(1, 'rgba(220,235,255,0)');
    ctx.fillStyle = rimLight;
    ctx.fillRect(0, 0, w, h);

    const tex = new THREE.CanvasTexture(this.canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    const nextRT = this.pmrem.fromEquirectangular(tex);
    tex.dispose();
    this.envRT?.dispose();
    this.envRT = nextRT;
    scene.environment = nextRT.texture;
  }

  dispose(): void {
    this.envRT?.dispose();
    this.envRT = null;
    this.pmrem?.dispose();
    this.pmrem = null;
    this.canvas = null;
    this.currentKey = '';
  }
}

export type ParticlePreset = 'none' | 'dust' | 'bokeh' | 'streaks';

/**
 * Deterministic 3D atmospheric depth particle field (dust motes, bokeh orbs,
 * or light streaks) that moves smoothly with frame time and respects camera FOV.
 */
export class AtmosphericParticles3D {
  readonly points: THREE.Points;
  private readonly count = 180;
  private readonly basePos: Float32Array;
  private readonly phases: Float32Array;
  private readonly geom: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;
  private readonly sprite: THREE.CanvasTexture;

  constructor() {
    this.basePos = new Float32Array(this.count * 3);
    this.phases = new Float32Array(this.count);
    const pos = new Float32Array(this.count * 3);

    const hash = (i: number, k: number) => {
      let x = Math.imul(i * 374761393 + k * 668265263, 1274126177);
      x ^= x >>> 16;
      return (x >>> 0) / 4294967296;
    };

    for (let i = 0; i < this.count; i++) {
      this.basePos[i * 3] = (hash(i, 1) - 0.5) * 1800;
      this.basePos[i * 3 + 1] = (hash(i, 2) - 0.5) * 1200;
      this.basePos[i * 3 + 2] = (hash(i, 3) - 0.5) * 1400;
      this.phases[i] = hash(i, 4) * Math.PI * 2;
      pos[i * 3] = this.basePos[i * 3];
      pos[i * 3 + 1] = this.basePos[i * 3 + 1];
      pos[i * 3 + 2] = this.basePos[i * 3 + 2];
    }

    this.geom = new THREE.BufferGeometry();
    this.geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    this.sprite = new THREE.CanvasTexture(c);

    this.mat = new THREE.PointsMaterial({
      map: this.sprite,
      color: 0xffffff,
      size: 14,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geom, this.mat);
    this.points.visible = false;
    this.points.frustumCulled = false;
  }

  update(preset: ParticlePreset, timeSec: number, tint = '#ffffff', opacity = 0.45): void {
    if (preset === 'none') {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;
    this.mat.color.set(tint);
    this.mat.opacity = Math.max(0.05, Math.min(1, opacity));
    this.mat.size = preset === 'bokeh' ? 38 : preset === 'streaks' ? 22 : 12;

    const attr = this.geom.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const ph = this.phases[i];
      const bx = this.basePos[i * 3];
      const by = this.basePos[i * 3 + 1];
      const bz = this.basePos[i * 3 + 2];
      if (preset === 'streaks') {
        arr[i * 3] = ((bx + timeSec * 140 + 900) % 1800) - 900;
        arr[i * 3 + 1] = by + Math.sin(timeSec * 0.7 + ph) * 18;
        arr[i * 3 + 2] = bz;
      } else {
        const speed = preset === 'bokeh' ? 0.35 : 0.65;
        arr[i * 3] = bx + Math.sin(timeSec * speed + ph) * 36;
        arr[i * 3 + 1] = by + Math.cos(timeSec * speed * 0.8 + ph * 1.3) * 28;
        arr[i * 3 + 2] = bz + Math.sin(timeSec * speed * 0.6 + ph * 0.7) * 30;
      }
    }
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.geom.dispose();
    this.mat.dispose();
    this.sprite.dispose();
  }
}
