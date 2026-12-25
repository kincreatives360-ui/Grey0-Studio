import {
  BufferAttribute,
  BufferGeometry,
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  Object3D,
} from 'three';

export interface Grey0ParticleEmitterConfig {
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

export interface Grey0ParticleSample {
  x: number;
  y: number;
  z: number;
  scale: number;
  alpha: number;
}

export const GREY0_DEFAULT_PARTICLE_CONFIG: Grey0ParticleEmitterConfig = {
  count: 240, seed: 1337, spreadX: 5.2, spreadY: 4.2, spreadZ: 3.8,
  velocityY: 0.6, gravity: -0.28, turbulence: 0.45, lifetimeSec: 4, size: 0.1, color: '#60a5fa',
};

export function createGrey0CrystalGeometry(size = 1.2, thickness = 0.24): BufferGeometry {
  const radius = Math.max(0.01, size * 0.5);
  const geometry = new OctahedronGeometry(radius, 1);
  geometry.scale(1, 1.25, Math.max(0.05, thickness / (radius * 1.2)));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createGrey0RibbonGeometry(threads = 16, segments = 24): BufferGeometry {
  const safeThreads = Math.max(4, Math.min(64, Math.round(threads)));
  const safeSegments = Math.max(4, Math.min(64, Math.round(segments)));
  const columns = safeSegments + 1;
  const perThread = columns * 2;
  const totalVertices = safeThreads * perThread;
  const positions = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);
  const rims = new Float32Array(totalVertices);
  const threadIds = new Float32Array(totalVertices);
  const indices: number[] = [];
  let vertex = 0;
  for (let thread = 0; thread < safeThreads; thread++) {
    for (let row = 0; row < 2; row++) {
      const v = (thread + row) / safeThreads;
      for (let column = 0; column < columns; column++) {
        const u = column / safeSegments;
        positions[vertex * 3] = u - 0.5;
        positions[vertex * 3 + 1] = v - 0.5;
        uvs[vertex * 2] = u;
        uvs[vertex * 2 + 1] = v;
        rims[vertex] = row === 0 ? -1 : 1;
        threadIds[vertex] = thread;
        vertex++;
      }
    }
    const base = thread * perThread;
    for (let column = 0; column < safeSegments; column++) {
      const bottomLeft = base + column;
      const bottomRight = bottomLeft + 1;
      const topLeft = base + columns + column;
      const topRight = topLeft + 1;
      indices.push(bottomLeft, bottomRight, topLeft, bottomRight, topRight, topLeft);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setAttribute('aRim', new BufferAttribute(rims, 1));
  geometry.setAttribute('aThread', new BufferAttribute(threadIds, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function grey0Hash01(seed: number): number {
  let value = (seed | 0) ^ 0x9e3779b9;
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export function evaluateGrey0ParticleAtTime(index: number, timeSec: number, config: Grey0ParticleEmitterConfig): Grey0ParticleSample {
  const life = Number.isFinite(config.lifetimeSec) ? Math.max(0.25, config.lifetimeSec) : 3;
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const seed = (Number.isFinite(config.seed) ? config.seed : 1) * 7919 + index * 104729;
  const phaseOffset = grey0Hash01(seed + 1) * life;
  const age = ((safeTime + phaseOffset) % life + life) % life;
  const normalizedAge = age / life;
  const baseX = (grey0Hash01(seed + 2) - 0.5) * config.spreadX;
  const baseY = (grey0Hash01(seed + 3) - 0.5) * config.spreadY;
  const baseZ = (grey0Hash01(seed + 4) - 0.5) * config.spreadZ;
  const velocityX = (grey0Hash01(seed + 5) - 0.5) * 0.4;
  const velocityY = config.velocityY * (0.5 + grey0Hash01(seed + 6));
  const velocityZ = (grey0Hash01(seed + 7) - 0.5) * 0.4;
  const frequency = 1.2 + grey0Hash01(seed + 8) * 2;
  const turbulenceX = Math.sin(age * frequency + index) * config.turbulence * normalizedAge;
  const turbulenceZ = Math.cos(age * frequency * 0.85 + index * 1.7) * config.turbulence * normalizedAge;
  const fadeIn = Math.min(1, normalizedAge / 0.15);
  const fadeOut = Math.min(1, (1 - normalizedAge) / 0.25);
  return {
    x: baseX + velocityX * age + turbulenceX,
    y: baseY + velocityY * age + 0.5 * config.gravity * age * age,
    z: baseZ + velocityZ * age + turbulenceZ,
    scale: config.size * (0.4 + 0.6 * Math.sin(normalizedAge * Math.PI)),
    alpha: Math.max(0, Math.min(1, fadeIn * fadeOut)),
  };
}

export class Grey0ParticleSystem {
  readonly mesh: InstancedMesh;
  private readonly dummy = new Object3D();
  private readonly capacity: number;

  constructor(capacity = 512, color = '#60a5fa') {
    const safeCapacity = Math.max(1, Math.min(10000, Math.round(capacity)));
    this.capacity = safeCapacity;
    const geometry = new IcosahedronGeometry(1, 1);
    const material = new MeshStandardMaterial({
      color: new Color(color), roughness: 0.35, metalness: 0.15, transparent: true,
      opacity: 0.85, depthWrite: false,
    });
    this.mesh = new InstancedMesh(geometry, material, safeCapacity);
    this.mesh.name = 'Grey0 instanced particles';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
  }

  update(timeSec: number, config: Grey0ParticleEmitterConfig): void {
    const count = Math.min(this.capacity, Math.max(0, Math.round(config.count)));
    this.mesh.count = count;
    const material = this.mesh.material as MeshStandardMaterial;
    material.color.set(config.color);
    for (let index = 0; index < count; index++) {
      const particle = evaluateGrey0ParticleAtTime(index, timeSec, config);
      this.dummy.position.set(particle.x, particle.y, particle.z);
      const scale = Math.max(0.001, particle.scale * particle.alpha);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(index, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
  }
}

export function createGrey0CrystalFallbackGeometry(size = 1): BufferGeometry {
  const geometry = new BoxGeometry(size, size, size * 0.18);
  geometry.computeVertexNormals();
  return geometry;
}
