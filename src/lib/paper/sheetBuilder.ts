import { clamp } from '@/lib/motion';
import type { PaperBendSpring, PaperEdgeSpring, PaperSheetData } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds an irregular jittered sheet mesh with randomized quad diagonals and
 * a 2D crease-guide field A(x, y) that weakens bending stiffness along crease
 * lines and seeds out-of-plane Z-buckling during PBD compression.
 */
export function buildSheet(
  sheetAspect: number,
  detail = 60,
  foldCount = 12,
  seed = 1,
): PaperSheetData {
  const meshRng = mulberry32(1 * 2654435761 + 1013904223);
  const rng = mulberry32(seed * 2654435761 + 1013904223);
  const safeAspect = clamp(sheetAspect, 0.35, 3.0);
  const s = Math.round(clamp(detail / 3.5, 10, 25)); // 17 for detail=60
  const cols = Math.max(10, Math.round(s / Math.max(1, safeAspect)));
  const rows = Math.max(10, Math.round(s * Math.min(1, safeAspect)));

  const vxCount = cols + 1;
  const vyCount = rows + 1;
  const vertexCount = vxCount * vyCount;
  const rest = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  const halfW = 0.5;
  const halfH = 0.5 * safeAspect;
  const cellW = 1 / cols;
  const cellH = safeAspect / rows;
  const shortSide = Math.min(1, safeAspect);

  for (let r = 0; r < vyCount; r++) {
    for (let c = 0; c < vxCount; c++) {
      const idx = r * vxCount + c;
      const interior = c > 0 && c < cols && r > 0 && r < rows;
      const jx = interior ? (meshRng() - 0.5) * 0.4 * cellW : 0;
      const jy = interior ? (meshRng() - 0.5) * 0.4 * cellH : 0;
      const x = -halfW + c * cellW + jx;
      const y = -halfH + r * cellH + jy;
      rest[idx * 3] = x;
      rest[idx * 3 + 1] = y;
      rest[idx * 3 + 2] = 0;
      uvs[idx * 2] = clamp((x + halfW), 0, 1);
      uvs[idx * 2 + 1] = clamp((y + halfH) / safeAspect, 0, 1);
    }
  }

  // Triangulate quads along randomized diagonals for irregular polyhedral facets
  const triCount = cols * rows * 2;
  const indices = new Uint32Array(triCount * 3);
  let ti = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i00 = r * vxCount + c;
      const i10 = i00 + 1;
      const i01 = i00 + vxCount;
      const i11 = i01 + 1;
      if (meshRng() > 0.5) {
        indices[ti++] = i00; indices[ti++] = i10; indices[ti++] = i11;
        indices[ti++] = i00; indices[ti++] = i11; indices[ti++] = i01;
      } else {
        indices[ti++] = i00; indices[ti++] = i10; indices[ti++] = i01;
        indices[ti++] = i10; indices[ti++] = i11; indices[ti++] = i01;
      }
    }
  }

  // Crease guide planes: Density (3..16) maps to numGuides (3..20)
  const numGuides = Math.round(clamp(foldCount, 3, 20));
  const guides: { gx: number; gy: number; phase: number; weight: number }[] = [];
  for (let g = 0; g < numGuides; g++) {
    const theta = rng() * Math.PI * 2;
    guides.push({
      gx: Math.cos(theta),
      gy: Math.sin(theta),
      phase: rng() * Math.PI * 2,
      weight: 0.5 + rng() * 0.5,
    });
  }

  const guideField = (x: number, y: number): number => {
    let peak = 0;
    for (let g = 0; g < guides.length; g++) {
      const gd = guides[g];
      const sVal = Math.sin(((x * gd.gx + y * gd.gy) / shortSide) * 3.5 + gd.phase);
      const val = Math.exp(-sVal * sVal * 100) * gd.weight;
      if (val > peak) peak = val;
    }
    return peak;
  };

  // Per-vertex Z buckling seed from guide planes
  const buckleZ = new Float32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    let b = 0;
    for (let g = 0; g < guides.length; g++) {
      const gd = guides[g];
      b += Math.sin(((x * gd.gx + y * gd.gy) / shortSide) * 6 + gd.phase) * gd.weight;
    }
    buckleZ[i] = b / Math.max(1, Math.sqrt(guides.length));
  }

  // Build unique edge springs and opposite-vertex bending springs
  const edgeMap = new Map<string, { a: number; b: number; opp: number[] }>();
  const addEdge = (a: number, b: number, opp: number) => {
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const key = `${lo}_${hi}`;
    let entry = edgeMap.get(key);
    if (!entry) {
      entry = { a: lo, b: hi, opp: [] };
      edgeMap.set(key, entry);
    }
    entry.opp.push(opp);
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3];
    const i1 = indices[t * 3 + 1];
    const i2 = indices[t * 3 + 2];
    addEdge(i0, i1, i2);
    addEdge(i1, i2, i0);
    addEdge(i2, i0, i1);
  }

  const distRest = (i: number, j: number) => {
    const dx = rest[i * 3] - rest[j * 3];
    const dy = rest[i * 3 + 1] - rest[j * 3 + 1];
    return Math.hypot(dx, dy);
  };

  const edges: PaperEdgeSpring[] = [];
  const bends: PaperBendSpring[] = [];
  let edgeSum = 0;

  for (const e of edgeMap.values()) {
    const len = distRest(e.a, e.b);
    edgeSum += len;
    edges.push({ a: e.a, b: e.b, restLen: len });

    if (e.opp.length === 2) {
      const o0 = e.opp[0];
      const o1 = e.opp[1];
      const mx = (rest[e.a * 3] + rest[e.b * 3]) * 0.5;
      const my = (rest[e.a * 3 + 1] + rest[e.b * 3 + 1]) * 0.5;
      const crease = guideField(mx, my);
      // Compliant (0.1) across crease lines, stiff (0.9) inside facets
      const stiffness = 0.1 + (1 - crease) * 0.8;
      bends.push({ a: o0, b: o1, restLen: distRest(o0, o1), stiffness });
    }
  }

  const avgEdge = edgeSum / Math.max(1, edges.length);

  return {
    vertexCount,
    triCount,
    sheetAspect: safeAspect,
    shortSide,
    avgEdge,
    rest,
    uvs,
    indices,
    edges,
    bends,
    buckleZ,
  };
}
