import * as THREE from 'three';

export type AOVPassMode = 'beauty' | 'depth' | 'normal' | 'cryptomatte';

export const AOV_PASS_OPTIONS: Array<{ id: AOVPassMode; label: string; description: string }> = [
  { id: 'beauty', label: 'Beauty', description: 'Full lit PBR/shader composite' },
  { id: 'depth', label: 'Z-Depth', description: 'Linearized camera depth buffer' },
  { id: 'normal', label: 'Normals', description: 'View-space surface normals' },
  { id: 'cryptomatte', label: 'ID Matte', description: 'Deterministic per-layer Cryptomatte ID colors' },
];

/**
 * Deterministic hash-to-RGB color for Cryptomatte / ID-Matte pass so every
 * Studio layer ID always maps to a distinct, repeatable flat matte color.
 */
export function cryptomatteColorForId(layerId: string): THREE.Color {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < layerId.length; i++) {
    h ^= layerId.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const hue = (h % 360) / 360;
  const sat = 0.68 + ((h >>> 8) % 25) / 100;
  const light = 0.48 + ((h >>> 16) % 20) / 100;
  return new THREE.Color().setHSL(hue, sat, light);
}

/**
 * Manages shared override materials for Depth, Normal, and Cryptomatte passes.
 */
export class AOVPassController {
  private depthMat: THREE.MeshDepthMaterial | null = null;
  private normalMat: THREE.MeshNormalMaterial | null = null;
  private matteCache = new Map<string, THREE.MeshBasicMaterial>();
  private savedMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();

  applyPass(scene: THREE.Scene, mode: AOVPassMode): () => void {
    if (mode === 'beauty') return () => {};

    if (mode === 'depth') {
      if (!this.depthMat) {
        this.depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
      }
      const prev = scene.overrideMaterial;
      scene.overrideMaterial = this.depthMat;
      return () => {
        scene.overrideMaterial = prev;
      };
    }

    if (mode === 'normal') {
      if (!this.normalMat) {
        this.normalMat = new THREE.MeshNormalMaterial();
      }
      const prev = scene.overrideMaterial;
      scene.overrideMaterial = this.normalMat;
      return () => {
        scene.overrideMaterial = prev;
      };
    }

    // Cryptomatte / per-layer ID matte
    this.savedMaterials.clear();
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const layerId = (obj.userData?.layerId as string | undefined) ?? obj.name ?? 'scene';
      let mat = this.matteCache.get(layerId);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({
          color: cryptomatteColorForId(layerId),
          side: THREE.DoubleSide,
        });
        this.matteCache.set(layerId, mat);
      }
      this.savedMaterials.set(obj, obj.material);
      obj.material = mat;
    });

    return () => {
      for (const [mesh, original] of this.savedMaterials) {
        mesh.material = original;
      }
      this.savedMaterials.clear();
    };
  }

  dispose(): void {
    this.depthMat?.dispose();
    this.normalMat?.dispose();
    this.depthMat = null;
    this.normalMat = null;
    for (const m of this.matteCache.values()) m.dispose();
    this.matteCache.clear();
    this.savedMaterials.clear();
  }
}
