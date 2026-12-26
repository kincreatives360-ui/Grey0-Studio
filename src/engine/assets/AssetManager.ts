import {
  ClampToEdgeWrapping,
  Data3DTexture,
  DataTexture,
  HalfFloatType,
  LinearFilter,
  NoColorSpace,
  RedFormat,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  UnsignedByteType,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Object3D, type Material, type BufferGeometry } from 'three';
import { GREY0_CARD_TEXTURE_PIXELS, GREY0_ENGINE_DEFAULTS } from '../constants';

export interface Grey0AssetResourceCounts {
  geometries: number;
  textures: number;
  materials: number;
}

export interface Grey0VolumeAsset {
  texture: Data3DTexture;
  dimensions: [number, number, number];
  origin: [number, number, number];
  voxelSize: number;
}

export async function gunzipGrey0Buffer(compressed: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(compressed);
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }
  return compressed;
}

export function parseGrey0SdfBuffer(buffer: ArrayBuffer): {
  dimensions: [number, number, number];
  origin: [number, number, number];
  voxelSize: number;
  voxels: Uint16Array;
} {
  if (buffer.byteLength < 64) throw new Error('Invalid Grey0 .sdf file: header too small.');
  const bytes = new Uint8Array(buffer);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'HSDF') throw new Error(`Invalid Grey0 .sdf magic: ${magic}`);
  const view = new DataView(buffer);
  const nx = view.getUint32(8, true);
  const ny = view.getUint32(12, true);
  const nz = view.getUint32(16, true);
  const origin: [number, number, number] = [
    view.getFloat32(20, true),
    view.getFloat32(24, true),
    view.getFloat32(28, true),
  ];
  const voxelSize = view.getFloat32(32, true);
  const expectedVoxels = nx * ny * nz;
  if (buffer.byteLength < 64 + expectedVoxels * 2) {
    throw new Error(`Invalid Grey0 .sdf payload: expected ${expectedVoxels * 2} voxel bytes.`);
  }
  const voxels = new Uint16Array(buffer.slice(64, 64 + expectedVoxels * 2));
  return { dimensions: [nx, ny, nz], origin, voxelSize, voxels };
}

export class Grey0AssetManager {
  private readonly textures = new Set<DataTexture>();
  private readonly volumeTextures = new Set<Data3DTexture>();
  private readonly loadedTextureResources = new Set<Texture>();
  private readonly loadedTextures = new Map<string, Promise<Texture>>();
  private readonly loadedVolumes = new Map<string, Promise<Grey0VolumeAsset>>();
  private readonly loadedModels = new Map<string, Promise<Object3D>>();
  private readonly ownedModelScenes = new Set<Object3D>();
  private disposed = false;

  createCardTexture(): DataTexture {
    this.assertActive();
    const texture = new DataTexture(
      GREY0_CARD_TEXTURE_PIXELS.slice(),
      GREY0_ENGINE_DEFAULTS.textureWidth,
      GREY0_ENGINE_DEFAULTS.textureHeight,
      RGBAFormat,
      UnsignedByteType,
    );
    texture.colorSpace = NoColorSpace;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    this.textures.add(texture);
    texture.addEventListener('dispose', () => this.textures.delete(texture));
    return texture;
  }

  adoptGrey0Texture<T extends Texture>(texture: T): T {
    this.assertActive();
    this.loadedTextureResources.add(texture);
    texture.addEventListener('dispose', () => this.loadedTextureResources.delete(texture));
    return texture;
  }

  async loadGrey0Texture(url: string, colorSpace: 'srgb' | 'linear' = 'srgb'): Promise<Texture> {
    this.assertActive();
    const key = `${url}|${colorSpace}`;
    let pending = this.loadedTextures.get(key);
    if (!pending) {
      const loader = new TextureLoader();
      pending = loader.loadAsync(url).then((texture) => {
        if (this.disposed) {
          texture.dispose();
          throw new Error('Grey0AssetManager was disposed while a texture was loading.');
        }
        texture.colorSpace = colorSpace === 'srgb' ? SRGBColorSpace : NoColorSpace;
        texture.flipY = false;
        texture.needsUpdate = true;
        this.loadedTextureResources.add(texture);
        return texture;
      });
      this.loadedTextures.set(key, pending);
    }
    return pending;
  }

  async loadGrey0Volume(url: string): Promise<Grey0VolumeAsset> {
    this.assertActive();
    let pending = this.loadedVolumes.get(url);
    if (!pending) {
      pending = fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`Failed to fetch Grey0 .sdf volume (${res.status}): ${url}`);
          return res.arrayBuffer();
        })
        .then(gunzipGrey0Buffer)
        .then((raw) => {
          const parsed = parseGrey0SdfBuffer(raw);
          if (this.disposed) {
            throw new Error('Grey0AssetManager was disposed while a volume was loading.');
          }
          const [nx, ny, nz] = parsed.dimensions;
          const texture = new Data3DTexture(parsed.voxels, nx, ny, nz);
          texture.format = RedFormat;
          texture.type = HalfFloatType;
          texture.minFilter = LinearFilter;
          texture.magFilter = LinearFilter;
          texture.wrapS = ClampToEdgeWrapping;
          texture.wrapT = ClampToEdgeWrapping;
          texture.wrapR = ClampToEdgeWrapping;
          texture.unpackAlignment = 1;
          texture.needsUpdate = true;
          this.volumeTextures.add(texture);
          texture.addEventListener('dispose', () => this.volumeTextures.delete(texture));
          return {
            texture,
            dimensions: parsed.dimensions,
            origin: parsed.origin,
            voxelSize: parsed.voxelSize,
          };
        });
      this.loadedVolumes.set(url, pending);
    }
    return pending;
  }

  async loadGrey0Model(url: string): Promise<Object3D> {
    this.assertActive();
    let pending = this.loadedModels.get(url);
    if (!pending) {
      const loader = new GLTFLoader();
      pending = loader.loadAsync(url).then((gltf) => {
        if (this.disposed) {
          this.disposeObjectResources(gltf.scene);
          throw new Error('Grey0AssetManager was disposed while a model was loading.');
        }
        this.ownedModelScenes.add(gltf.scene);
        return gltf.scene;
      });
      this.loadedModels.set(url, pending);
    }
    const source = await pending;
    this.assertActive();
    return source.clone(true);
  }

  getResourceCounts(): Grey0AssetResourceCounts {
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    const textures = new Set<Texture>([...this.textures, ...this.volumeTextures, ...this.loadedTextureResources]);
    for (const root of this.ownedModelScenes) {
      root.traverse((object) => {
        const mesh = object as Object3D & { geometry?: BufferGeometry; material?: Material | Material[] };
        if (mesh.geometry) geometries.add(mesh.geometry);
        const objectMaterials = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
        for (const material of objectMaterials) {
          materials.add(material);
          for (const value of Object.values(material)) {
            if (value instanceof Texture) textures.add(value);
          }
        }
      });
    }
    return { geometries: geometries.size, textures: textures.size, materials: materials.size };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const texture of [...this.textures]) texture.dispose();
    this.textures.clear();
    for (const texture of [...this.volumeTextures]) texture.dispose();
    this.volumeTextures.clear();
    for (const pending of this.loadedVolumes.values()) void pending.catch(() => {});
    this.loadedVolumes.clear();
    for (const texture of this.loadedTextureResources) texture.dispose();
    this.loadedTextureResources.clear();
    for (const pending of this.loadedTextures.values()) void pending.catch(() => {});
    this.loadedTextures.clear();
    for (const root of this.ownedModelScenes) this.disposeObjectResources(root);
    this.ownedModelScenes.clear();
    this.loadedModels.clear();
  }

  private disposeObjectResources(root: Object3D): void {
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    const textures = new Set<Texture>();
    root.traverse((object) => {
      const mesh = object as Object3D & { geometry?: BufferGeometry; material?: Material | Material[] };
      if (mesh.geometry) geometries.add(mesh.geometry);
      const objectMaterials = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
      for (const material of objectMaterials) {
        materials.add(material);
        for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('Grey0AssetManager has been disposed.');
  }
}
