import { Mesh, MeshBasicMaterial, PlaneGeometry, type BufferAttribute, type BufferGeometry, type Material, type Texture } from 'three';
import { GREY0_ENGINE_DEFAULTS } from '../constants';
import { createGrey0ExtrudedCardGeometry } from './extrudedCard';
import { makeCornerPeelGeometry, makeCurlPlaneGeometry, makeStickerRollGeometry } from '@/three3d/cardMesh';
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
      bend: definition?.bend ?? 0,
      bendY: definition?.bendY ?? 0,
      curl: definition?.curl,
      cornerPeel: definition?.cornerPeel,
      peelAngle: definition?.peelAngle,
      peelDirection: definition?.peelDirection,
      peelSoftness: definition?.peelSoftness,
      stickerPeelFront: definition?.stickerPeelFront,
      stickerCurlRadius: definition?.stickerCurlRadius,
    };
    const isStickerRoll = cardDefinition.depth <= 1e-5 && cardDefinition.stickerPeelFront !== undefined;
    const isCornerPeel = cardDefinition.depth <= 1e-5 && !isStickerRoll && (cardDefinition.cornerPeel ?? 0) > 1e-4;
    const isCurl = cardDefinition.depth <= 1e-5 && !isStickerRoll && !isCornerPeel && Math.abs(cardDefinition.curl ?? 0) > 1e-4;
    const geometry = cardDefinition.depth > 1e-5
      ? createGrey0ExtrudedCardGeometry(cardDefinition)
      : isStickerRoll
        ? makeStickerRollGeometry(cardDefinition.stickerPeelFront!, cardDefinition.stickerCurlRadius ?? 0.2, cardDefinition.peelDirection ?? 45)
        : isCornerPeel
          ? makeCornerPeelGeometry(cardDefinition.cornerPeel!, cardDefinition.peelAngle ?? Math.PI, cardDefinition.curl ?? 0, cardDefinition.peelDirection ?? 45, cardDefinition.peelSoftness ?? 0)
          : isCurl
            ? makeCurlPlaneGeometry(cardDefinition.curl!)
            : new PlaneGeometry(cardDefinition.width, cardDefinition.height, 36, Math.abs(cardDefinition.bendY ?? 0) > 1e-4 ? 24 : 12);
    const position = geometry.attributes.position;
    const uv = geometry.attributes.uv as BufferAttribute;
    const bend = Math.max(-0.45, Math.min(0.45, cardDefinition.bend ?? 0));
    const bendY = Math.max(-0.45, Math.min(0.45, cardDefinition.bendY ?? 0));
    const isDeformedPreset = isStickerRoll || isCornerPeel || isCurl;
    const applyBend = cardDefinition.depth <= 1e-5 && !isDeformedPreset && (Math.abs(bend) > 1e-4 || Math.abs(bendY) > 1e-4);
    for (let index = 0; index < position.count; index += 1) {
      const px = position.getX(index);
      const py = position.getY(index);
      if (isDeformedPreset) {
        position.setXYZ(index, px * cardDefinition.width, py * cardDefinition.height, position.getZ(index) * cardDefinition.width);
      } else {
        uv.setXY(index, px / cardDefinition.width + 0.5, py / cardDefinition.height + 0.5);
        if (applyBend) {
          const u = px / Math.max(1e-5, cardDefinition.width);
          const v = py / Math.max(1e-5, cardDefinition.height);
          const pz = bend * cardDefinition.width * (1 - 4 * u * u) + bendY * cardDefinition.height * (1 - 4 * v * v);
          position.setZ(index, pz);
        }
      }
    }
    if (applyBend || isDeformedPreset) {
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
    if (!isDeformedPreset) uv.needsUpdate = true;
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
