import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type CenterpieceShape =
  | 'auto'
  | 'extruded'
  | 'faceted-gem'
  | 'crystal-slab'
  | 'chrome-rose'
  | 'chrome-asterisk'
  | 'chrome-sphere'
  | 'custom-glb';

export type CenterpieceFinish =
  | 'auto'
  | 'true-image'
  | 'acrylic'
  | 'chrome'
  | 'gold'
  | 'holo'
  | 'liquid-mercury'
  | 'frosted-glass'
  | 'clear-glass'
  | 'custom';

export interface CenterpieceFinishParams {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envMapIntensity: number;
  transmission: number;
  ior: number;
  dispersion: number;
  iridescence: number;
  iridescenceIOR: number;
  defaultColor?: string;
}

export function resolveCenterpieceFinish(
  finish: CenterpieceFinish | string | undefined,
  shape: CenterpieceShape | string,
  hasImage: boolean
): CenterpieceFinishParams {
  const resolved: CenterpieceFinish =
    !finish || finish === 'auto'
      ? hasImage
        ? 'true-image'
        : shape === 'chrome-rose' || shape === 'chrome-asterisk' || shape === 'chrome-sphere' || shape === 'custom-glb'
          ? 'chrome'
          : 'clear-glass'
      : (finish as CenterpieceFinish);

  switch (resolved) {
    case 'true-image':
      return {
        metalness: 0,
        roughness: 0.65,
        clearcoat: 0.05,
        clearcoatRoughness: 0.35,
        envMapIntensity: 0.3,
        transmission: 0,
        ior: 1.45,
        dispersion: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
      };
    case 'acrylic':
      return {
        metalness: 0,
        roughness: 0.14,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.75,
        transmission: 0,
        ior: 1.49,
        dispersion: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
      };
    case 'chrome':
      return {
        metalness: 1.0,
        roughness: 0.042,
        clearcoat: 0.95,
        clearcoatRoughness: 0.022,
        envMapIntensity: 2.35,
        transmission: 0,
        ior: 2.333,
        dispersion: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
      };
    case 'gold':
      return {
        metalness: 1.0,
        roughness: 0.14,
        clearcoat: 0.75,
        clearcoatRoughness: 0.08,
        envMapIntensity: 2.1,
        transmission: 0,
        ior: 2.0,
        dispersion: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
        defaultColor: '#f5c451',
      };
    case 'holo':
      return {
        metalness: 0.85,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 2.0,
        transmission: 0,
        ior: 1.8,
        dispersion: 0,
        iridescence: 1.0,
        iridescenceIOR: 1.45,
      };
    case 'liquid-mercury':
      return {
        metalness: 1.0,
        roughness: 0.015,
        clearcoat: 1.0,
        clearcoatRoughness: 0.01,
        envMapIntensity: 2.8,
        transmission: 0,
        ior: 2.4,
        dispersion: 0,
        iridescence: 0.25,
        iridescenceIOR: 1.35,
      };
    case 'frosted-glass':
      return {
        metalness: 0,
        roughness: 0.34,
        clearcoat: 0.45,
        clearcoatRoughness: 0.25,
        envMapIntensity: 1.2,
        transmission: 0.92,
        ior: 1.52,
        dispersion: 0.85,
        iridescence: 0,
        iridescenceIOR: 1.3,
      };
    case 'clear-glass':
    default:
      return {
        metalness: 0,
        roughness: 0.03,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.5,
        transmission: 0.98,
        ior: 1.68,
        dispersion: 0.9,
        iridescence: 0,
        iridescenceIOR: 1.3,
      };
  }
}

export interface CrystalConfig {
  logoUrl?: string | null;
  glbUrl?: string | null;
  shape?: CenterpieceShape;
  finish?: CenterpieceFinish;
  size?: number; // px / units, default ~120
  thickness?: number; // px / units, default ~24
  ior?: number; // 1.0 - 2.5, default 1.65
  dispersion?: number; // 0.0 - 2.0, default 0.85
  roughness?: number; // 0.0 - 1.0, default 0.04
  metalness?: number; // 0.0 - 1.0, default 0.04
  clearcoat?: number; // 0.0 - 1.0, default 1.0
  clearcoatRoughness?: number; // 0.0 - 1.0, default 0.04
  envMapIntensity?: number; // 0.0 - 5.0, default 1.5
  transmission?: number; // 0.0 - 1.0, default 0.98
  iridescence?: number; // 0.0 - 1.0
  iridescenceIOR?: number; // 1.0 - 2.5
  wireframe?: boolean;
  tint?: string; // hex color, default #ffffff
  useTint?: boolean; // when false, color stays neutral #ffffff so uploaded image shows true colors
  opacity?: number; // 0.0 - 1.0, default 1.0
  showImage?: boolean; // map uploaded image texture onto extruded 3D mesh
}

export interface CrystalBuildResult {
  group: THREE.Group;
  glassMesh: THREE.Mesh;
  innerMesh?: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

// Bounded in-memory geometry and texture cache to prevent rebuilding on every frame
const MAX_CRYSTAL_CACHE = 32;
const geometryCache = new Map<string, THREE.BufferGeometry>();
const textureCache = new Map<string, THREE.Texture>();

function setCachedGeometry(key: string, geom: THREE.BufferGeometry): void {
  if (geometryCache.has(key)) geometryCache.delete(key);
  geometryCache.set(key, geom);
  while (geometryCache.size > MAX_CRYSTAL_CACHE) {
    const oldest = geometryCache.keys().next().value;
    if (!oldest) break;
    geometryCache.get(oldest)?.dispose();
    geometryCache.delete(oldest);
  }
}

function setCachedTexture(key: string, tex: THREE.Texture): void {
  if (textureCache.has(key)) textureCache.delete(key);
  textureCache.set(key, tex);
  while (textureCache.size > MAX_CRYSTAL_CACHE) {
    const oldest = textureCache.keys().next().value;
    if (!oldest) break;
    textureCache.get(oldest)?.dispose();
    textureCache.delete(oldest);
  }
}

/**
 * Creates the high-refraction physical glass material.
 */
export function createGlassMaterial(config: Partial<CrystalConfig> = {}): THREE.MeshPhysicalMaterial {
  const useTint = config.useTint ?? true;
  const tint = useTint ? (config.tint || '#ffffff') : '#ffffff';
  const ior = config.ior ?? 1.65;
  const dispersion = config.dispersion ?? 0.85;
  const roughness = config.roughness ?? 0.04;
  const metalness = config.metalness ?? 0.04;
  const clearcoat = config.clearcoat ?? 1.0;
  const clearcoatRoughness = config.clearcoatRoughness ?? 0.04;
  const envMapIntensity = config.envMapIntensity ?? 1.5;
  const iridescence = config.iridescence ?? 0;
  const iridescenceIOR = config.iridescenceIOR ?? 1.3;
  const isMetallic = metalness > 0.35;
  const transmission = config.transmission ?? (isMetallic ? 0 : 0.98);
  const opacity = config.opacity ?? 1.0;
  const thickness = (config.thickness ?? 24) * 0.08;
  const wireframe = Boolean(config.wireframe);
  const isTransparent = transmission > 0.01 || opacity < 0.99;

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(tint),
    transmission,
    opacity,
    transparent: isTransparent,
    roughness,
    metalness,
    ior,
    dispersion: transmission > 0.01 ? dispersion : 0,
    thickness: Math.max(0.5, thickness),
    attenuationColor: new THREE.Color(tint),
    attenuationDistance: 120,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity,
    iridescence,
    iridescenceIOR,
    iridescenceThicknessRange: [120, 620],
    reflectivity: isMetallic ? 1.0 : 0.8,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#ffffff'),
    wireframe,
    side: THREE.DoubleSide,
    depthWrite: !isTransparent,
  });
}

/**
 * Creates a default faceted 3D crystal gem geometry when no logo is uploaded.
 */
export function createDefaultCrystalGeometry(size: number, thickness: number): THREE.BufferGeometry {
  const cacheKey = `default-gem-${size.toFixed(1)}-${thickness.toFixed(1)}`;
  const cached = geometryCache.get(cacheKey);
  if (cached) return cached;

  // Faceted 3D crystal: Octahedral base scaled non-uniformly into a gem prism
  const radius = size * 0.5;
  const geom = new THREE.OctahedronGeometry(radius, 1);
  geom.scale(1, 1.25, thickness / (radius * 1.2));
  geom.computeVertexNormals();

  setCachedGeometry(cacheKey, geom);
  return geom;
}

/**
 * Builds a stepped/terraced voxel rose sculpture matching K95's /3d/rosa.glb silhouette.
 */
export function createVoxelRoseGeometry(size: number, thickness: number): THREE.BufferGeometry {
  const cacheKey = `voxel-rose-${size.toFixed(1)}-${thickness.toFixed(1)}`;
  const cached = geometryCache.get(cacheKey);
  if (cached) return cached;

  const grid = 15;
  const half = Math.floor(grid / 2);
  const cell = size / grid;
  const maxDepth = Math.max(thickness * 1.4, size * 0.48);
  const boxes: THREE.BufferGeometry[] = [];

  for (let gx = -half; gx <= half; gx++) {
    for (let gy = -half; gy <= half; gy++) {
      const nx = gx / half;
      const ny = gy / half;
      const r = Math.hypot(nx, ny);
      const theta = Math.atan2(ny, nx);

      // Rose silhouette: 5-lobe outer petals + 3-lobe inner petals + dense bud core + short stem
      const petalWave = 0.78 + 0.18 * Math.cos(theta * 5 + r * 2.2) + 0.08 * Math.sin(theta * 3 - r * 3.0);
      const isStem = Math.abs(nx) <= 0.16 && ny < -0.58 && ny >= -1.05;
      const inFlower = r <= petalWave;
      if (!inFlower && !isStem) continue;

      let heightSteps = 1;
      if (isStem && !inFlower) {
        heightSteps = 2;
      } else {
        const ringBand = Math.max(0, 1 - r / petalWave);
        const spiralRidge = 0.5 + 0.5 * Math.sin(r * 13.0 - theta * 2.0);
        heightSteps = Math.max(1, Math.min(6, Math.round(1 + ringBand * 3.8 + spiralRidge * 1.4)));
      }

      const depth = (heightSteps / 6) * maxDepth;
      const box = new THREE.BoxGeometry(cell * 0.99, cell * 0.99, depth);
      box.translate(gx * cell, gy * cell, 0);
      boxes.push(box);
    }
  }

  const merged = boxes.length > 0 ? mergeGeometries(boxes, false) : new THREE.BoxGeometry(size * 0.5, size * 0.5, maxDepth);
  for (const b of boxes) b.dispose();
  merged.center();
  merged.computeVertexNormals();

  setCachedGeometry(cacheKey, merged);
  return merged;
}

/**
 * Builds a stepped voxel 6-arm asterisk sculpture.
 */
export function createVoxelAsteriskGeometry(size: number, thickness: number): THREE.BufferGeometry {
  const cacheKey = `voxel-asterisk-${size.toFixed(1)}-${thickness.toFixed(1)}`;
  const cached = geometryCache.get(cacheKey);
  if (cached) return cached;

  const grid = 15;
  const half = Math.floor(grid / 2);
  const cell = size / grid;
  const maxDepth = Math.max(thickness * 1.2, size * 0.42);
  const boxes: THREE.BufferGeometry[] = [];

  for (let gx = -half; gx <= half; gx++) {
    for (let gy = -half; gy <= half; gy++) {
      const nx = gx / half;
      const ny = gy / half;
      const r = Math.hypot(nx, ny);
      if (r > 1.0) continue;

      const theta = Math.atan2(ny, nx);
      const armMask = Math.abs(Math.cos(theta * 3)) > 0.72 || r < 0.28;
      if (!armMask) continue;

      const steps = Math.max(1, Math.min(5, Math.round(5 - r * 3.5)));
      const depth = (steps / 5) * maxDepth;
      const box = new THREE.BoxGeometry(cell * 0.99, cell * 0.99, depth);
      box.translate(gx * cell, gy * cell, 0);
      boxes.push(box);
    }
  }

  const merged = boxes.length > 0 ? mergeGeometries(boxes, false) : new THREE.BoxGeometry(size * 0.5, size * 0.5, maxDepth);
  for (const b of boxes) b.dispose();
  merged.center();
  merged.computeVertexNormals();

  setCachedGeometry(cacheKey, merged);
  return merged;
}

/**
 * Builds a faceted chrome sphere / geodesic icosahedron.
 */
export function createChromeSphereGeometry(size: number): THREE.BufferGeometry {
  const cacheKey = `chrome-sphere-${size.toFixed(1)}`;
  const cached = geometryCache.get(cacheKey);
  if (cached) return cached;

  const geom = new THREE.IcosahedronGeometry(size * 0.48, 2);
  geom.computeVertexNormals();
  setCachedGeometry(cacheKey, geom);
  return geom;
}

async function loadGlbGeometry(url: string, size: number): Promise<THREE.BufferGeometry | null> {
  const cacheKey = `glb-${url}-${size.toFixed(1)}`;
  const cached = geometryCache.get(cacheKey);
  if (cached) return cached;

  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const parts: THREE.BufferGeometry[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        const cloned = obj.geometry.clone();
        cloned.applyMatrix4(obj.matrixWorld);
        if (cloned.index) {
          const nonIndexed = cloned.toNonIndexed();
          cloned.dispose();
          nonIndexed.computeVertexNormals();
          parts.push(nonIndexed);
        } else {
          cloned.computeVertexNormals();
          parts.push(cloned);
        }
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const val of Object.values(mat)) {
          if (val instanceof THREE.Texture) val.dispose();
        }
        mat.dispose();
      }
    }
  });

  if (parts.length === 0) return null;
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (parts.length > 1) {
    for (const p of parts) p.dispose();
  }
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (box) {
    const dim = new THREE.Vector3();
    box.getSize(dim);
    const maxDim = Math.max(dim.x, dim.y, dim.z);
    if (maxDim > 0) {
      const s = size / maxDim;
      merged.scale(s, s, s);
    }
  }
  merged.center();
  merged.computeVertexNormals();
  setCachedGeometry(cacheKey, merged);
  return merged;
}

/**
 * Creates a beveled 3D crystal slab / prism geometry.
 */
export function createCrystalSlabGeometry(
  size: number,
  thickness: number,
  radius = 12,
  aspect = 1
): THREE.BufferGeometry {
  const safeAspect = Math.max(0.4, Math.min(2.5, aspect || 1));
  const w = safeAspect >= 1 ? size : size * safeAspect;
  const h = safeAspect >= 1 ? size / safeAspect : size;
  const cacheKey = `slab-${w.toFixed(1)}-${h.toFixed(1)}-${thickness.toFixed(1)}-${radius}`;
  const cached = geometryCache.get(cacheKey);
  if (cached) return cached;

  const r = Math.min(radius, Math.min(w, h) * 0.25);
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: Math.min(thickness * 0.2, 5),
    bevelThickness: Math.min(thickness * 0.25, 6),
  });
  geom.center();
  geom.computeVertexNormals();

  setCachedGeometry(cacheKey, geom);
  return geom;
}

/**
 * Parses SVG source and produces a centered, scaled 3D ExtrudeGeometry.
 */
export function createExtrudedSvgGeometry(svgText: string, targetSize: number, thickness: number): THREE.BufferGeometry | null {
  try {
    const loader = new SVGLoader();
    const svgData = loader.parse(svgText);
    if (!svgData.paths || svgData.paths.length === 0) return null;

    const allShapes: THREE.Shape[] = [];
    for (const path of svgData.paths) {
      const shapes = SVGLoader.createShapes(path);
      allShapes.push(...shapes);
    }

    if (allShapes.length === 0) return null;

    // Measure 2D shape bounds before extrusion so depth and bevels stay proportional to targetSize
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const s of allShapes) {
      for (const pt of s.getPoints(12)) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }
    }
    const rawW = Math.max(1e-4, maxX - minX);
    const rawH = Math.max(1e-4, maxY - minY);
    const s = targetSize / Math.max(rawW, rawH);

    const geom = new THREE.ExtrudeGeometry(allShapes, {
      depth: thickness / s,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: Math.min(thickness * 0.12, targetSize * 0.035, 3.5) / s,
      bevelThickness: Math.min(thickness * 0.16, 4.5) / s,
      curveSegments: 24,
    });

    geom.center();
    // Invert Y because SVG coordinates point downward, keeping uniform scale across X/Y/Z
    geom.scale(s, -s, s);
    geom.center();
    geom.computeVertexNormals();
    return geom;
  } catch (err) {
    console.warn('[CrystalGeometry] Failed to parse SVG:', err);
    return null;
  }
}

interface TracedAlphaResult {
  shapes: THREE.Shape[];
  drawW: number;
  drawH: number;
  gridW: number;
  gridH: number;
}

/**
 * Traces alpha threshold boundary using sub-pixel Marching Squares + hole nesting
 * to produce smooth, complete 3D shapes (including all letters and inner holes).
 */
export function traceAlphaToShapeWithBounds(img: HTMLImageElement, maxSampleRes = 384): TracedAlphaResult | null {
  try {
    const natW = Math.max(1, img.naturalWidth || img.width || maxSampleRes);
    const natH = Math.max(1, img.naturalHeight || img.height || maxSampleRes);
    const aspect = natW / natH;
    const drawW = aspect >= 1 ? maxSampleRes : Math.max(32, Math.round(maxSampleRes * aspect));
    const drawH = aspect >= 1 ? Math.max(32, Math.round(maxSampleRes / aspect)) : maxSampleRes;
    const pad = 4;
    const gridW = drawW + pad * 2;
    const gridH = drawH + pad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = gridW;
    canvas.height = gridH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, gridW, gridH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, pad, pad, drawW, drawH);
    const idata = ctx.getImageData(0, 0, gridW, gridH);
    const data = idata.data;

    let transparentCount = 0;
    const drawPixels = drawW * drawH;
    const rawAlpha = new Float32Array(gridW * gridH);
    for (let y = 0; y < gridH; y++) {
      for (let x = 0; x < gridW; x++) {
        const a = data[(y * gridW + x) * 4 + 3];
        rawAlpha[y * gridW + x] = a;
        if (x >= pad && x < pad + drawW && y >= pad && y < pad + drawH && a < 200) {
          transparentCount++;
        }
      }
    }

    if (transparentCount < drawPixels * 0.04) {
      return null;
    }

    // Light 3x3 Gaussian blur on alpha field so aliased edges interpolate smoothly
    const alpha = new Float32Array(gridW * gridH);
    for (let y = 1; y < gridH - 1; y++) {
      for (let x = 1; x < gridW - 1; x++) {
        const i = y * gridW + x;
        alpha[i] =
          (rawAlpha[i - gridW - 1] + 2 * rawAlpha[i - gridW] + rawAlpha[i - gridW + 1] +
            2 * rawAlpha[i - 1] + 4 * rawAlpha[i] + 2 * rawAlpha[i + 1] +
            rawAlpha[i + gridW - 1] + 2 * rawAlpha[i + gridW] + rawAlpha[i + gridW + 1]) / 16;
      }
    }

    const T = 120;
    const interp = (a: number, b: number): number => {
      const denom = b - a;
      if (Math.abs(denom) < 1e-4) return 0.5;
      return Math.max(0.001, Math.min(0.999, (T - a) / denom));
    };

    type Pt = [number, number];
    const segments: [Pt, Pt][] = [];

    for (let y = 0; y < gridH - 1; y++) {
      for (let x = 0; x < gridW - 1; x++) {
        const a00 = alpha[y * gridW + x];
        const a10 = alpha[y * gridW + (x + 1)];
        const a11 = alpha[(y + 1) * gridW + (x + 1)];
        const a01 = alpha[(y + 1) * gridW + x];

        const code = (a00 >= T ? 8 : 0) | (a10 >= T ? 4 : 0) | (a11 >= T ? 2 : 0) | (a01 >= T ? 1 : 0);
        if (code === 0 || code === 15) continue;

        const top: Pt = [x + interp(a00, a10), y];
        const right: Pt = [x + 1, y + interp(a10, a11)];
        const bottom: Pt = [x + interp(a01, a11), y + 1];
        const left: Pt = [x, y + interp(a00, a01)];

        switch (code) {
          case 1: segments.push([left, bottom]); break;
          case 2: segments.push([bottom, right]); break;
          case 3: segments.push([left, right]); break;
          case 4: segments.push([right, top]); break;
          case 5: {
            const center = (a00 + a10 + a11 + a01) * 0.25;
            if (center >= T) {
              segments.push([left, top]);
              segments.push([bottom, right]);
            } else {
              segments.push([left, bottom]);
              segments.push([right, top]);
            }
            break;
          }
          case 6: segments.push([bottom, top]); break;
          case 7: segments.push([left, top]); break;
          case 8: segments.push([top, left]); break;
          case 9: segments.push([top, bottom]); break;
          case 10: {
            const center = (a00 + a10 + a11 + a01) * 0.25;
            if (center >= T) {
              segments.push([top, right]);
              segments.push([left, bottom]);
            } else {
              segments.push([top, left]);
              segments.push([bottom, right]);
            }
            break;
          }
          case 11: segments.push([right, top]); break;
          case 12: segments.push([right, left]); break;
          case 13: segments.push([bottom, right]); break;
          case 14: segments.push([left, bottom]); break;
        }
      }
    }

    if (segments.length === 0) return null;

    // Chain Marching Squares segments into closed loops
    const keyOf = (p: Pt): string => `${Math.round(p[0] * 1024)},${Math.round(p[1] * 1024)}`;
    const adj = new Map<string, { to: Pt; segIdx: number }[]>();
    for (let i = 0; i < segments.length; i++) {
      const [p0, p1] = segments[i];
      const k0 = keyOf(p0);
      const k1 = keyOf(p1);
      if (!adj.has(k0)) adj.set(k0, []);
      if (!adj.has(k1)) adj.set(k1, []);
      adj.get(k0)!.push({ to: p1, segIdx: i });
      adj.get(k1)!.push({ to: p0, segIdx: i });
    }

    const used = new Uint8Array(segments.length);
    const loops: { pts: Pt[]; absArea: number }[] = [];

    for (let i = 0; i < segments.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const [start, second] = segments[i];
      const loop: Pt[] = [start, second];
      const startKey = keyOf(start);
      let curr = second;
      let guard = 0;
      while (guard++ < segments.length + 4) {
        const ck = keyOf(curr);
        if (ck === startKey && loop.length > 2) break;
        const neighbors = adj.get(ck);
        if (!neighbors) break;
        let nextPt: Pt | null = null;
        for (const nb of neighbors) {
          if (!used[nb.segIdx]) {
            used[nb.segIdx] = 1;
            nextPt = nb.to;
            break;
          }
        }
        if (!nextPt) break;
        loop.push(nextPt);
        curr = nextPt;
      }

      if (loop.length < 6) continue;

      // Convert from image-top-left to Three.js Y-up centered coordinates
      const yUp: Pt[] = loop.map(([px, py]) => [px - gridW * 0.5, -(py - gridH * 0.5)]);
      const area = Math.abs(signedPolygonArea(yUp));
      if (area >= 8) {
        loops.push({ pts: yUp, absArea: area });
      }
    }

    if (loops.length === 0) return null;

    // Sort largest area first so enclosing outer shapes precede inner holes
    loops.sort((a, b) => b.absArea - a.absArea);

    const outers: { idx: number; pts: Pt[]; holes: Pt[][] }[] = [];
    for (let i = 0; i < loops.length; i++) {
      const testPt = loops[i].pts[0];
      let depth = 0;
      let parentOuter: { idx: number; pts: Pt[]; holes: Pt[][] } | null = null;

      for (const outer of outers) {
        if (pointInPolygon(testPt, outer.pts)) {
          depth++;
          parentOuter = outer;
        }
      }

      // Also check if inside any hole of parentOuter (island inside a hole -> new outer!)
      if (parentOuter && depth % 2 === 1) {
        let insideHole = false;
        for (const h of parentOuter.holes) {
          if (pointInPolygon(testPt, h)) {
            insideHole = true;
            break;
          }
        }
        if (!insideHole) {
          parentOuter.holes.push(loops[i].pts);
          continue;
        }
      }

      if (outers.length < 64) {
        outers.push({ idx: i, pts: loops[i].pts, holes: [] });
      }
    }

    const shapes: THREE.Shape[] = [];
    for (const o of outers) {
      const outerSmoothed = smoothClosedPolygon(simplifyPoints(o.pts, 0.5), 1);
      if (outerSmoothed.length < 4) continue;
      const shape = new THREE.Shape();
      shape.moveTo(outerSmoothed[0][0], outerSmoothed[0][1]);
      for (let i = 1; i < outerSmoothed.length; i++) {
        shape.lineTo(outerSmoothed[i][0], outerSmoothed[i][1]);
      }
      shape.closePath();

      for (const hPts of o.holes) {
        const holeSmoothed = smoothClosedPolygon(simplifyPoints(hPts, 0.45), 1);
        if (holeSmoothed.length < 4) continue;
        const holePath = new THREE.Path();
        holePath.moveTo(holeSmoothed[0][0], holeSmoothed[0][1]);
        for (let i = 1; i < holeSmoothed.length; i++) {
          holePath.lineTo(holeSmoothed[i][0], holeSmoothed[i][1]);
        }
        holePath.closePath();
        shape.holes.push(holePath);
      }

      shapes.push(shape);
    }

    return shapes.length > 0 ? { shapes, drawW, drawH, gridW, gridH } : null;
  } catch (err) {
    console.warn('[CrystalGeometry] Alpha trace error:', err);
    return null;
  }
}

export function traceAlphaToShape(img: HTMLImageElement, maxSampleRes = 384): THREE.Shape[] | null {
  return traceAlphaToShapeWithBounds(img, maxSampleRes)?.shapes ?? null;
}

function signedPolygonArea(pts: [number, number][]): number {
  let area = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  return area * 0.5;
}

function pointInPolygon(pt: [number, number], poly: [number, number][]): boolean {
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function smoothClosedPolygon(pts: [number, number][], iterations = 2): [number, number][] {
  let current = pts;
  for (let iter = 0; iter < iterations; iter++) {
    const n = current.length;
    if (n < 3) break;
    const next: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const p0 = current[i];
      const p1 = current[(i + 1) % n];
      next.push([0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]]);
      next.push([0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]]);
    }
    current = next;
  }
  return current;
}

function simplifyPoints(pts: [number, number][], tolerance: number): [number, number][] {
  if (pts.length <= 4) return pts;
  const result: [number, number][] = [pts[0]];
  let last = pts[0];
  const tolSq = tolerance * tolerance;

  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const dx = p[0] - last[0];
    const dy = p[1] - last[1];
    if (dx * dx + dy * dy >= tolSq) {
      result.push(p);
      last = p;
    }
  }
  return result;
}

/**
 * Loads image texture with caching.
 */
export function loadCrystalTexture(url: string): Promise<THREE.Texture | null> {
  const cached = textureCache.get(url);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        setCachedTexture(url, tex);
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}

/**
 * Builds the complete 3D Glass Crystal Centerpiece object.
 */
export async function buildCrystalCenterpiece(config: CrystalConfig): Promise<CrystalBuildResult> {
  const size = config.size ?? 120;
  const thickness = config.thickness ?? 24;
  const shapeMode = config.shape ?? 'auto';
  const logoUrl = config.logoUrl;

  const group = new THREE.Group();
  group.name = 'CrystalCenterpiece';

  const glassMat = createGlassMaterial(config);
  let geometry: THREE.BufferGeometry | null = null;
  let innerMesh: THREE.Mesh | undefined;

  if (shapeMode === 'chrome-rose') {
    geometry = createVoxelRoseGeometry(size, thickness);
  } else if (shapeMode === 'chrome-asterisk') {
    geometry = createVoxelAsteriskGeometry(size, thickness);
  } else if (shapeMode === 'chrome-sphere') {
    geometry = createChromeSphereGeometry(size);
  } else if (shapeMode === 'custom-glb' && config.glbUrl) {
    try {
      geometry = await loadGlbGeometry(config.glbUrl, size);
    } catch {
      geometry = null;
    }
    if (!geometry) {
      geometry = createVoxelRoseGeometry(size, thickness);
    }
  } else if (logoUrl) {
    const isSvg = logoUrl.endsWith('.svg') || logoUrl.startsWith('data:image/svg+xml') || logoUrl.includes('<svg');

    if (isSvg && (shapeMode === 'auto' || shapeMode === 'extruded')) {
      try {
        let svgText = '';
        if (logoUrl.startsWith('data:image/svg+xml')) {
          const commaIdx = logoUrl.indexOf(',');
          const dataStr = logoUrl.slice(commaIdx + 1);
          svgText = logoUrl.includes(';base64,') ? atob(dataStr) : decodeURIComponent(dataStr);
        } else if (logoUrl.startsWith('<svg')) {
          svgText = logoUrl;
        } else {
          const res = await fetch(logoUrl);
          if (!res.ok) throw new Error(`Failed to fetch SVG (${res.status})`);
          svgText = await res.text();
        }

        if (svgText) {
          geometry = createExtrudedSvgGeometry(svgText, size, thickness);
        }
      } catch (err) {
        console.warn('[CrystalGeometry] Error loading SVG string:', err);
      }
    } else if (!isSvg && (shapeMode === 'auto' || shapeMode === 'extruded')) {
      // Try alpha contour tracing on PNG
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject();
          img.src = logoUrl;
        });

        const traced = traceAlphaToShapeWithBounds(img, 384);
        if (traced && traced.shapes.length > 0) {
          const { shapes, drawW, drawH } = traced;
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (const s of shapes) {
            for (const pt of s.getPoints(8)) {
              if (pt.x < minX) minX = pt.x;
              if (pt.x > maxX) maxX = pt.x;
              if (pt.y < minY) minY = pt.y;
              if (pt.y > maxY) maxY = pt.y;
            }
          }
          const rawW = Math.max(1e-4, maxX - minX);
          const rawH = Math.max(1e-4, maxY - minY);
          const scaleFactor = size / Math.max(rawW, rawH);

          const scalePath = <T extends THREE.Path>(src: THREE.Path, target: T): T => {
            const pts = src.getPoints(1);
            pts.forEach((pt, idx) => {
              const sx = pt.x * scaleFactor;
              const sy = pt.y * scaleFactor;
              if (idx === 0) target.moveTo(sx, sy);
              else target.lineTo(sx, sy);
            });
            target.closePath();
            return target;
          };

          const scaledShapes = shapes.map((s) => {
            const scaled = scalePath(s, new THREE.Shape());
            for (const h of s.holes) {
              scaled.holes.push(scalePath(h, new THREE.Path()));
            }
            return scaled;
          });

          const extrudeGeom = new THREE.ExtrudeGeometry(scaledShapes, {
            depth: thickness,
            bevelEnabled: true,
            bevelSegments: 4,
            steps: 1,
            bevelSize: Math.min(thickness * 0.08, size * 0.016, 2.0),
            bevelThickness: Math.min(thickness * 0.12, 3.0),
            curveSegments: 24,
          });

          // Track center shift before centering so UV mapping aligns 1:1 with original image coordinates
          extrudeGeom.computeBoundingBox();
          const bb = extrudeGeom.boundingBox!;
          const shiftX = (bb.min.x + bb.max.x) * 0.5;
          const shiftY = (bb.min.y + bb.max.y) * 0.5;
          extrudeGeom.center();

          const imgSpanX = Math.max(1e-4, drawW * scaleFactor);
          const imgSpanY = Math.max(1e-4, drawH * scaleFactor);
          const posAttr = extrudeGeom.attributes.position;
          const uvAttr = extrudeGeom.attributes.uv;
          if (posAttr && uvAttr) {
            for (let i = 0; i < posAttr.count; i++) {
              const vx = posAttr.getX(i) + shiftX;
              const vy = posAttr.getY(i) + shiftY;
              uvAttr.setXY(i, vx / imgSpanX + 0.5, vy / imgSpanY + 0.5);
            }
            uvAttr.needsUpdate = true;
          }

          extrudeGeom.computeVertexNormals();
          geometry = extrudeGeom;

          if (config.showImage !== false) {
            const tex = await loadCrystalTexture(logoUrl);
            if (tex) {
              glassMat.map = tex;
              glassMat.needsUpdate = true;
            }
          }
        }
      } catch {
        // Fallback to slab below
      }
    }

    // If still no geometry (or shapeMode === 'faceted-gem' | 'crystal-slab')
    if (!geometry) {
      const tex = await loadCrystalTexture(logoUrl);
      const texImg = tex?.image as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number } | undefined;
      const imgW = Math.max(1, texImg?.naturalWidth || texImg?.width || 1);
      const imgH = Math.max(1, texImg?.naturalHeight || texImg?.height || 1);
      const imgAspect = imgW / imgH;

      if (shapeMode === 'faceted-gem') {
        geometry = createDefaultCrystalGeometry(size, thickness);
      } else {
        geometry = createCrystalSlabGeometry(size, thickness, 14, imgAspect);
      }

      // Add inner floating logo medallion inside the glass crystal preserving natural aspect ratio
      if (tex) {
        const innerMat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const innerMax = size * 0.72;
        const innerW = imgAspect >= 1 ? innerMax : innerMax * imgAspect;
        const innerH = imgAspect >= 1 ? innerMax / imgAspect : innerMax;
        const innerGeom = new THREE.PlaneGeometry(innerW, innerH);
        innerMesh = new THREE.Mesh(innerGeom, innerMat);
        innerMesh.position.z = 0.1;
        group.add(innerMesh);
      }
    }
  } else {
    // Default 3D crystal when no custom logo is uploaded
    geometry = createDefaultCrystalGeometry(size, thickness);
  }

  const glassMesh = new THREE.Mesh(geometry, glassMat);
  glassMesh.castShadow = true;
  glassMesh.receiveShadow = true;
  group.add(glassMesh);

  return {
    group,
    glassMesh,
    innerMesh,
    material: glassMat,
    dispose: () => {
      glassMat.dispose();
      let isCachedGeom = false;
      for (const g of geometryCache.values()) {
        if (g === glassMesh.geometry) {
          isCachedGeom = true;
          break;
        }
      }
      if (!isCachedGeom) {
        glassMesh.geometry.dispose();
      }
      if (innerMesh) {
        innerMesh.geometry.dispose();
        if (innerMesh.material instanceof THREE.Material) innerMesh.material.dispose();
      }
      group.clear();
    },
  };
}
