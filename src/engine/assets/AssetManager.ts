import { DataTexture, LinearFilter, NoColorSpace, RGBAFormat, SRGBColorSpace, Texture, TextureLoader, UnsignedByteType } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Object3D, type Material, type BufferGeometry } from 'three';
import { GREY0_CARD_TEXTURE_PIXELS, GREY0_ENGINE_DEFAULTS } from '../constants';

export interface Grey0AssetResourceCounts {
  geometries: number;
  textures: number;
  materials: number;
}

export class Grey0AssetManager {
  private readonly textures = new Set<DataTexture>();
  private readonly loadedTextureResources = new Set<Texture>();
  private readonly loadedTextures = new Map<string, Promise<Texture>>();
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
        texture.needsUpdate = true;
        this.loadedTextureResources.add(texture);
        return texture;
      });
      this.loadedTextures.set(key, pending);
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
    const textures = new Set<Texture>([...this.textures, ...this.loadedTextureResources]);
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
