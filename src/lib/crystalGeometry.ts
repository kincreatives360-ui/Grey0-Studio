import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

export interface CrystalConfig {
  logoUrl?: string | null;
  shape?: 'auto' | 'extruded' | 'faceted-gem' | 'crystal-slab';
  size?: number; // px / units, default ~120
  thickness?: number; // px / units, default ~24
  ior?: number; // 1.0 - 2.5, default 1.65
  dispersion?: number; // 0.0 - 2.0, default 0.85
  roughness?: number; // 0.0 - 0.4, default 0.04
  tint?: string; // hex color, default #ffffff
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
  const tint = config.tint || '#ffffff';
  const ior = config.ior ?? 1.65;
  const dispersion = config.dispersion ?? 0.85;
  const roughness = config.roughness ?? 0.04;
  const thickness = (config.thickness ?? 24) * 0.08;

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(tint),
    transmission: 0.98,
    opacity: 1,
    transparent: true,
    roughness: roughness,
    metalness: 0.04,
    ior: ior,
    dispersion: dispersion,
    thickness: Math.max(0.5, thickness),
    attenuationColor: new THREE.Color(tint),
    attenuationDistance: 120,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.8,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#ffffff'),
    side: THREE.DoubleSide,
    depthWrite: false,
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
 * Creates a beveled 3D crystal slab / prism geometry.
 */
export function createCrystalSlabGeometry(size: number, thickness: number, radius = 12): THREE.BufferGeometry {
  const cacheKey = `slab-${size.toFixed(1)}-${thickness.toFixed(1)}-${radius}`;
  const cached = geometryCache.get(cacheKey);
  if (cached) return cached;

  const w = size;
  const h = size;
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

    const geom = new THREE.ExtrudeGeometry(allShapes, {
      depth: thickness,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: Math.min(thickness * 0.15, 3),
      bevelThickness: Math.min(thickness * 0.2, 4),
      curveSegments: 16,
    });

    geom.center();
    geom.computeBoundingBox();
    const box = geom.boundingBox!;
    const sx = box.max.x - box.min.x;
    const sy = box.max.y - box.min.y;
    const maxDim = Math.max(sx, sy);

    if (maxDim > 0) {
      const s = targetSize / maxDim;
      // Invert Y because SVG coordinates point downward
      geom.scale(s, -s, s);
      geom.center();
    }
    geom.computeVertexNormals();
    return geom;
  } catch (err) {
    console.warn('[CrystalGeometry] Failed to parse SVG:', err);
    return null;
  }
}

/**
 * Traces alpha threshold boundary from an HTMLImageElement canvas to create extruded 3D shapes.
 */
export function traceAlphaToShape(img: HTMLImageElement, sampleRes = 120): THREE.Shape[] | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = sampleRes;
    canvas.height = sampleRes;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, sampleRes, sampleRes);
    ctx.drawImage(img, 0, 0, sampleRes, sampleRes);
    const idata = ctx.getImageData(0, 0, sampleRes, sampleRes);
    const data = idata.data;

    // Check if image has transparency
    let transparentCount = 0;
    const totalPixels = sampleRes * sampleRes;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 200) transparentCount++;
    }

    // If image has virtually no transparency (<8%), treat as rectangular or solid
    if (transparentCount < totalPixels * 0.08) {
      return null;
    }

    // Marching squares or edge detector to find contours
    const threshold = 128;
    const binaryGrid: boolean[] = new Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      binaryGrid[i] = data[i * 4 + 3] >= threshold;
    }

    // Simple multi-polygon contour tracer
    const visited = new Uint8Array(totalPixels);
    const contours: [number, number][][] = [];

    const getPixel = (x: number, y: number): boolean => {
      if (x < 0 || x >= sampleRes || y < 0 || y >= sampleRes) return false;
      return binaryGrid[y * sampleRes + x];
    };

    // Find border loops
    for (let y = 1; y < sampleRes - 1; y++) {
      for (let x = 1; x < sampleRes - 1; x++) {
        const idx = y * sampleRes + x;
        if (binaryGrid[idx] && !visited[idx]) {
          // Check if it's on an outer boundary
          if (!getPixel(x - 1, y) || !getPixel(x + 1, y) || !getPixel(x, y - 1) || !getPixel(x, y + 1)) {
            // Trace boundary
            const pts = traceBoundary(x, y, binaryGrid, visited, sampleRes);
            if (pts && pts.length >= 8) {
              contours.push(pts);
            }
          }
        }
      }
    }

    if (contours.length === 0) return null;

    // Sort contours by perimeter length descending
    contours.sort((a, b) => b.length - a.length);

    // Take the largest contours (max 4) and simplify them
    const shapes: THREE.Shape[] = [];
    for (const rawPts of contours.slice(0, 4)) {
      const simplified = simplifyPoints(rawPts, 1.5);
      if (simplified.length < 4) continue;

      const shape = new THREE.Shape();
      const first = simplified[0];
      shape.moveTo(first[0], first[1]);
      for (let i = 1; i < simplified.length; i++) {
        shape.lineTo(simplified[i][0], simplified[i][1]);
      }
      shape.closePath();
      shapes.push(shape);
    }

    return shapes.length > 0 ? shapes : null;
  } catch (err) {
    console.warn('[CrystalGeometry] Alpha trace error:', err);
    return null;
  }
}

function traceBoundary(
  startX: number,
  startY: number,
  grid: boolean[],
  visited: Uint8Array,
  res: number
): [number, number][] | null {
  const points: [number, number][] = [];
  let cx = startX;
  let cy = startY;

  // 8 directions (clockwise)
  const dx = [0, 1, 1, 1, 0, -1, -1, -1];
  const dy = [-1, -1, 0, 1, 1, 1, 0, -1];
  let dir = 7;

  const maxSteps = res * 4;
  let steps = 0;

  while (steps++ < maxSteps) {
    points.push([cx - res / 2, -(cy - res / 2)]);
    visited[cy * res + cx] = 1;

    let foundNext = false;
    const startDir = (dir + 5) % 8; // turn counter-clockwise 90-135 deg to scan
    for (let i = 0; i < 8; i++) {
      const nd = (startDir + i) % 8;
      const nx = cx + dx[nd];
      const ny = cy + dy[nd];
      if (nx >= 0 && nx < res && ny >= 0 && ny < res && grid[ny * res + nx]) {
        cx = nx;
        cy = ny;
        dir = nd;
        foundNext = true;
        break;
      }
    }

    if (!foundNext) break;
    if (cx === startX && cy === startY && points.length > 3) break;
  }

  return points.length >= 8 ? points : null;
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

  if (logoUrl) {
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

        const shapes = traceAlphaToShape(img, 128);
        if (shapes && shapes.length > 0) {
          const extrudeGeom = new THREE.ExtrudeGeometry(shapes, {
            depth: thickness,
            bevelEnabled: true,
            bevelSegments: 3,
            steps: 1,
            bevelSize: Math.min(thickness * 0.15, 3),
            bevelThickness: Math.min(thickness * 0.2, 4),
          });
          extrudeGeom.center();
          extrudeGeom.computeBoundingBox();
          const box = extrudeGeom.boundingBox!;
          const maxDim = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
          if (maxDim > 0) {
            extrudeGeom.scale(size / maxDim, size / maxDim, 1);
            extrudeGeom.center();
          }
          extrudeGeom.computeVertexNormals();
          geometry = extrudeGeom;
        }
      } catch {
        // Fallback to slab below
      }
    }

    // If still no geometry (or shapeMode === 'faceted-gem' | 'crystal-slab')
    if (!geometry) {
      if (shapeMode === 'faceted-gem') {
        geometry = createDefaultCrystalGeometry(size, thickness);
      } else {
        geometry = createCrystalSlabGeometry(size, thickness, 14);
      }

      // Add inner floating logo medallion inside the glass crystal
      const tex = await loadCrystalTexture(logoUrl);
      if (tex) {
        const innerMat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const innerGeom = new THREE.PlaneGeometry(size * 0.72, size * 0.72);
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
