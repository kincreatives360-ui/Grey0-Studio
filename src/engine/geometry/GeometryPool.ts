import { Mesh, MeshBasicMaterial, PlaneGeometry, type BufferAttribute, type BufferGeometry, type Material, type Texture } from 'three';
import { GREY0_ENGINE_DEFAULTS } from '../constants';
import { createGrey0ExtrudedCardGeometry } from './extrudedCard';
import { createGrey0ContactShadowMaterial, createGrey0OpticalCardMaterial, createGrey0OpticalSideMaterial } from '../materials/opticalCard';
import { createGrey0CrystalGeometry, createGrey0RibbonGeometry, Grey0ParticleSystem } from './proceduralMeshes';
import type { Grey0CardDefinition } from '../ir/types';

export class Grey0GeometryPool {
  private readonly geometries = new Set<BufferGeometry>();
  private readonly materials = new Set<Material>();
  private disposed = false;

  createTexturedCard(texture: Texture, definition?: Partial<Grey0CardDefinition>): Mesh {
    this.assertActive();
    const cardDefinition: Grey0CardDefinition = {
      width: definition?.width ?? GREY0_ENGINE_DEFAULTS.cardWidth,
      height: definition?.height ?? GREY0_ENGINE_DEFAULTS.cardHeight,
      depth: definition?.depth ?? GREY0_ENGINE_DEFAULTS.cardDepth,
      cornerRadius: definition?.cornerRadius ?? GREY0_ENGINE_DEFAULTS.cardCornerRadius,
      color: definition?.color ?? 0xffffff,
    };
    const geometry = cardDefinition.depth > 1e-5
      ? createGrey0ExtrudedCardGeometry(cardDefinition)
      : new PlaneGeometry(cardDefinition.width, cardDefinition.height, 40, 16);
    const position = geometry.attributes.position;
    const uv = geometry.attributes.uv as BufferAttribute;
    for (let index = 0; index < position.count; index += 1) {
      uv.setXY(index, position.getX(index) / cardDefinition.width + 0.5, position.getY(index) / cardDefinition.height + 0.5);
    }
    uv.needsUpdate = true;
    const faceMaterial = createGrey0OpticalCardMaterial(texture, cardDefinition.width, cardDefinition.height);
    const sideMaterial = cardDefinition.depth > 1e-5 ? createGrey0OpticalSideMaterial(cardDefinition.color) : null;
    const card = new Mesh(geometry, sideMaterial ? [faceMaterial, sideMaterial] : faceMaterial);
    card.name = 'Grey0 textured extruded card';
    card.castShadow = true;
    card.receiveShadow = true;
    this.trackGeometry(geometry);
    this.trackMaterial(faceMaterial);
    if (sideMaterial) this.trackMaterial(sideMaterial);
    const shadowGeometry = new PlaneGeometry(cardDefinition.width + 0.22, cardDefinition.height + 0.22);
    const shadowMaterial = createGrey0ContactShadowMaterial();
    shadowMaterial.uniforms.uGrey0Size.value.set(cardDefinition.width, cardDefinition.height);
    shadowMaterial.uniforms.uGrey0Radius.value = cardDefinition.cornerRadius;
    const contactShadow = new Mesh(shadowGeometry, shadowMaterial);
    contactShadow.name = 'Grey0 contact shadow';
    contactShadow.position.z = -Math.max(0.01, cardDefinition.depth) / 2 - 0.012;
    contactShadow.renderOrder = -1;
    card.add(contactShadow);
    this.trackGeometry(shadowGeometry);
    this.trackMaterial(shadowMaterial);
    return card;
  }

  createCard(material: Material, name: string, ownsMaterial = true): Mesh {
    this.assertActive();
    const geometry = createGrey0ExtrudedCardGeometry({
      width: GREY0_ENGINE_DEFAULTS.cardWidth,
      height: GREY0_ENGINE_DEFAULTS.cardHeight,
      depth: GREY0_ENGINE_DEFAULTS.cardDepth,
      cornerRadius: GREY0_ENGINE_DEFAULTS.cardCornerRadius,
      color: 0xffffff,
    });
    this.trackGeometry(geometry);
    if (ownsMaterial) this.trackMaterial(material);
    const card = new Mesh(geometry, material);
    card.name = name;
    card.castShadow = true;
    card.receiveShadow = true;
    return card;
  }

  createGrey0CrystalMesh(material: Material, size = 1.2, thickness = 0.24): Mesh {
    this.assertActive();
    const geometry = createGrey0CrystalGeometry(size, thickness);
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Grey0 procedural crystal';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.trackGeometry(geometry);
    this.trackMaterial(material);
    return mesh;
  }

  createGrey0RibbonMesh(material: Material, threads = 16, segments = 24, width = 1.6, height = 1): Mesh {
    this.assertActive();
    const geometry = createGrey0RibbonGeometry(threads, segments);
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Grey0 procedural ribbon';
    mesh.scale.set(width, height, 1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.trackGeometry(geometry);
    this.trackMaterial(material);
    return mesh;
  }

  createGrey0ParticleSystem(capacity = 512, color = '#60a5fa'): Grey0ParticleSystem {
    this.assertActive();
    const particles = new Grey0ParticleSystem(capacity, color);
    this.trackGeometry(particles.mesh.geometry);
    const materials = Array.isArray(particles.mesh.material) ? particles.mesh.material : [particles.mesh.material];
    for (const material of materials) this.trackMaterial(material);
    return particles;
  }

  createGrey0TextGlyphMesh(texture: Texture, width: number, height: number): Mesh {
    this.assertActive();
    const geometry = new PlaneGeometry(width, height);
    const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Grey0 kinetic text glyph';
    this.trackGeometry(geometry);
    this.trackMaterial(material);
    return mesh;
  }

  createTrackedMesh(geometry: BufferGeometry, material: Material, name: string, ownsGeometry = true): Mesh {
    this.assertActive();
    if (ownsGeometry) this.trackGeometry(geometry);
    this.trackMaterial(material);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  getResourceCounts(): { geometries: number; materials: number } {
    return { geometries: this.geometries.size, materials: this.materials.size };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const geometry of [...this.geometries]) geometry.dispose();
    for (const material of [...this.materials]) material.dispose();
    this.geometries.clear();
    this.materials.clear();
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('Grey0GeometryPool has been disposed.');
  }

  private trackGeometry(geometry: BufferGeometry): void {
    this.geometries.add(geometry);
    geometry.addEventListener('dispose', () => this.geometries.delete(geometry));
  }

  private trackMaterial(material: Material): void {
    this.materials.add(material);
    material.addEventListener('dispose', () => this.materials.delete(material));
  }
}
