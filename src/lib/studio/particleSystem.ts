import * as THREE from 'three';

export interface ParticleEmitterConfig {
  count: number;
  seed: number;
  spreadX: number;
  spreadY: number;
  spreadZ: number;
  velocityY: number;
  gravity: number;
  turbulence: number;
  lifetimeSec: number;
  size: number;
  color: string;
}

export const DEFAULT_PARTICLE_CONFIG: ParticleEmitterConfig = {
  count: 240,
  seed: 1337,
  spreadX: 520,
  spreadY: 420,
  spreadZ: 380,
  velocityY: 60,
  gravity: -28,
  turbulence: 45,
  lifetimeSec: 4.0,
  size: 10,
  color: '#60a5fa',
};

export interface ParticleSample {
  x: number;
  y: number;
  z: number;
  scale: number;
  alpha: number;
}

function hash01(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministic, frame-scrubbable 3D particle evaluation.
 * Because particle state is a closed-form function of (index, timeSec, config),
 * timeline scrubbing and headless export always produce identical frames.
 */
export function evaluateParticleAtTime(
  index: number,
  timeSec: number,
  cfg: ParticleEmitterConfig,
): ParticleSample {
  const safeLife = Number.isFinite(cfg.lifetimeSec) ? Math.max(0.25, cfg.lifetimeSec) : 3;
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const s0 = (Number.isFinite(cfg.seed) ? cfg.seed : 1) * 7919 + index * 104729;
  const phaseOffset = hash01(s0 + 1) * safeLife;
  const life = safeLife;
  const age = ((safeTime + phaseOffset) % life + life) % life;
  const norm = age / life;

  const baseX = (hash01(s0 + 2) - 0.5) * cfg.spreadX;
  const baseY = (hash01(s0 + 3) - 0.5) * cfg.spreadY;
  const baseZ = (hash01(s0 + 4) - 0.5) * cfg.spreadZ;

  const vx = (hash01(s0 + 5) - 0.5) * 40;
  const vy = cfg.velocityY * (0.5 + hash01(s0 + 6));
  const vz = (hash01(s0 + 7) - 0.5) * 40;

  const freq = 1.2 + hash01(s0 + 8) * 2.0;
  const turbX = Math.sin(age * freq + index) * cfg.turbulence * norm;
  const turbZ = Math.cos(age * freq * 0.85 + index * 1.7) * cfg.turbulence * norm;

  const x = baseX + vx * age + turbX;
  const y = baseY + vy * age + 0.5 * cfg.gravity * age * age;
  const z = baseZ + vz * age + turbZ;

  // Smooth fade-in (first 15%) and fade-out (last 25%)
  const fadeIn = Math.min(1, norm / 0.15);
  const fadeOut = Math.min(1, (1 - norm) / 0.25);
  const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
  const scale = cfg.size * (0.4 + 0.6 * Math.sin(norm * Math.PI));

  return { x, y, z, scale, alpha };
}

/**
 * GPU-instanced Three.js particle emitter backed by `THREE.InstancedMesh`.
 */
export class StudioParticleSystem {
  readonly mesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private capacity: number;

  constructor(maxCount = 512, color = '#60a5fa') {
    this.capacity = Math.max(1, maxCount);
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: 0.85,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  update(timeSec: number, cfg: ParticleEmitterConfig): void {
    const count = Math.min(this.capacity, Math.max(0, Math.round(cfg.count)));
    this.mesh.count = count;
    const mat = this.mesh.material as THREE.MeshStandardMaterial;
    mat.color.set(cfg.color);

    for (let i = 0; i < count; i++) {
      const p = evaluateParticleAtTime(i, timeSec, cfg);
      this.dummy.position.set(p.x, p.y, p.z);
      const s = Math.max(0.001, p.scale * p.alpha);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
