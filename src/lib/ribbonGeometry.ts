import * as THREE from 'three';

const geometryCache = new Map<string, THREE.BufferGeometry>();

/**
 * Builds an indexed BufferGeometry for a card sliced horizontally into `threads` ribbons,
 * each ribbon subdivided into `segments` horizontal divisions for fluttering.
 * 
 * Based on Clément Grellier's Unwoven geometry:
 * - position: normalized in [-0.5, 0.5] along X and Y (scaled by root.scale to pixel card size)
 * - uv: standard [0..1] mapping across the entire card
 * - aRim: -1 at the bottom edge of each ribbon, +1 at the top edge (used for core width shrinkage and shading)
 * - aThread: ribbon index 0 .. threads-1 (used for per-ribbon pseudorandom seed, escape speed and drift)
 */
export function getRibbonGeometry(threads: number, segments: number): THREE.BufferGeometry {
  const safeThreads = Math.max(4, Math.min(64, Math.round(threads)));
  const safeSegments = Math.max(4, Math.min(64, Math.round(segments)));
  const key = `${safeThreads}:${safeSegments}`;
  
  const cached = geometryCache.get(key);
  if (cached) return cached;

  const columns = safeSegments + 1;
  const perThread = columns * 2;
  const totalVertices = safeThreads * perThread;

  const positions = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);
  const rims = new Float32Array(totalVertices);
  const threadIds = new Float32Array(totalVertices);
  const indices: number[] = [];

  let v = 0;
  for (let t = 0; t < safeThreads; t++) {
    for (let row = 0; row < 2; row++) {
      const vy = (t + row) / safeThreads; // 0 at bottom of card, 1 at top
      for (let c = 0; c < columns; c++) {
        const ux = c / safeSegments;
        positions[v * 3 + 0] = ux - 0.5;
        positions[v * 3 + 1] = vy - 0.5;
        positions[v * 3 + 2] = 0;

        uvs[v * 2 + 0] = ux;
        uvs[v * 2 + 1] = vy;

        rims[v] = row === 0 ? -1 : 1;
        threadIds[v] = t;
        v++;
      }
    }

    const base = t * perThread;
    for (let c = 0; c < safeSegments; c++) {
      const bl = base + c;
      const br = base + c + 1;
      const tl = base + columns + c;
      const tr = base + columns + c + 1;
      indices.push(bl, br, tl, br, tr, tl);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aRim', new THREE.BufferAttribute(rims, 1));
  geometry.setAttribute('aThread', new THREE.BufferAttribute(threadIds, 1));
  geometry.setIndex(indices);

  geometryCache.set(key, geometry);
  return geometry;
}
