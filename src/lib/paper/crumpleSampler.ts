import * as THREE from 'three';
import { clamp, smooth } from '@/lib/motion';
import type { PaperBakeResult } from './types';

interface SubdivTopology {
  vertexCount: number;
  triCount: number;
  indices: Uint32Array;
  uvs: Float32Array;
  rest: Float32Array;
  /** For each subdivided vertex: [parentA, parentB]. Original vertices have parentA === parentB. */
  parents: Uint32Array;
  /** Adjacency list offsets + neighbor indices for Taubin smoothing. */
  adjOffsets: Uint32Array;
  adjNeighbors: Uint32Array;
}

function buildMidpointSubdivision(bake: PaperBakeResult): SubdivTopology {
  const { vertexCount: origV, triCount: origT, indices: origIdx, uvs: origUv, rest: origRest } = bake;
  const edgeMid = new Map<string, number>();
  const parentsList: number[] = [];
  const uvList: number[] = [];
  const restList: number[] = [];

  for (let i = 0; i < origV; i++) {
    parentsList.push(i, i);
    uvList.push(origUv[i * 2], origUv[i * 2 + 1]);
    restList.push(origRest[i * 3], origRest[i * 3 + 1], origRest[i * 3 + 2]);
  }

  const getMid = (a: number, b: number): number => {
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const key = `${lo}_${hi}`;
    const found = edgeMid.get(key);
    if (found !== undefined) return found;
    const idx = parentsList.length / 2;
    edgeMid.set(key, idx);
    parentsList.push(lo, hi);
    uvList.push((origUv[lo * 2] + origUv[hi * 2]) * 0.5, (origUv[lo * 2 + 1] + origUv[hi * 2 + 1]) * 0.5);
    restList.push(
      (origRest[lo * 3] + origRest[hi * 3]) * 0.5,
      (origRest[lo * 3 + 1] + origRest[hi * 3 + 1]) * 0.5,
      (origRest[lo * 3 + 2] + origRest[hi * 3 + 2]) * 0.5,
    );
    return idx;
  };

  const triCount = origT * 4;
  const indices = new Uint32Array(triCount * 3);
  let ptr = 0;
  for (let t = 0; t < origT; t++) {
    const a = origIdx[t * 3];
    const b = origIdx[t * 3 + 1];
    const c = origIdx[t * 3 + 2];
    const ab = getMid(a, b);
    const bc = getMid(b, c);
    const ca = getMid(c, a);
    indices[ptr++] = a; indices[ptr++] = ab; indices[ptr++] = ca;
    indices[ptr++] = ab; indices[ptr++] = b; indices[ptr++] = bc;
    indices[ptr++] = ca; indices[ptr++] = bc; indices[ptr++] = c;
    indices[ptr++] = ab; indices[ptr++] = bc; indices[ptr++] = ca;
  }

  const vertexCount = parentsList.length / 2;
  const adjSets: Set<number>[] = Array.from({ length: vertexCount }, () => new Set<number>());
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2];
    adjSets[a].add(b); adjSets[a].add(c);
    adjSets[b].add(a); adjSets[b].add(c);
    adjSets[c].add(a); adjSets[c].add(b);
  }

  const adjOffsets = new Uint32Array(vertexCount + 1);
  let totalAdj = 0;
  for (let i = 0; i < vertexCount; i++) {
    adjOffsets[i] = totalAdj;
    totalAdj += adjSets[i].size;
  }
  adjOffsets[vertexCount] = totalAdj;
  const adjNeighbors = new Uint32Array(totalAdj);
  let k = 0;
  for (let i = 0; i < vertexCount; i++) {
    for (const nb of adjSets[i]) adjNeighbors[k++] = nb;
  }

  return {
    vertexCount,
    triCount,
    indices,
    uvs: new Float32Array(uvList),
    rest: new Float32Array(restList),
    parents: new Uint32Array(parentsList),
    adjOffsets,
    adjNeighbors,
  };
}

/**
 * Evaluates baked PBD paper keyframes onto a reusable BufferGeometry,
 * applying Memory relief, optional 1->4 midpoint subdivision + Taubin
 * smoothing when Sharpness < 1, dihedral-thresholded facet normals, and
 * area-weighted mean irradiance for brightness normalization.
 */
export class CrumpleSampler {
  readonly bake: PaperBakeResult;
  private subdiv: SubdivTopology | null = null;
  private coarsePos: Float32Array;
  private subPos: Float32Array | null = null;
  private subTemp: Float32Array | null = null;

  constructor(bake: PaperBakeResult) {
    this.bake = bake;
    this.coarsePos = new Float32Array(bake.vertexCount * 3);
  }

  private ensureSubdiv(): SubdivTopology {
    if (!this.subdiv) {
      this.subdiv = buildMidpointSubdivision(this.bake);
      this.subPos = new Float32Array(this.subdiv.vertexCount * 3);
      this.subTemp = new Float32Array(this.subdiv.vertexCount * 3);
    }
    return this.subdiv;
  }

  /**
   * Samples deformed positions & normals into `geometry` (non-indexed for crisp
   * dihedral-thresholded facets) and returns area-weighted mean irradiance.
   */
  sampleIntoGeometry(
    geometry: THREE.BufferGeometry,
    variantIndex: number,
    amount: number,
    memory: number,
    sharpness: number,
    lightDir: THREE.Vector3,
    keyIntensity: number,
  ): number {
    const { layouts, rest, uvs, indices, vertexCount, triCount, sheetAspect } = this.bake;
    const layout = layouts[((variantIndex % layouts.length) + layouts.length) % layouts.length];
    const fold = clamp(amount, 0, 1);
    const mem = clamp(memory, 0, 1);
    const memRemap = mem > 0.5 ? 0.5 + 2 * smooth((mem - 0.5) / 0.5) : mem;
    const memWeight = 0.6 * memRemap * (1 - fold);

    // 1. Interpolate coarse PBD keyframes + permanent crease relief
    const fFloat = fold * (layout.frameCount - 1);
    const f0 = Math.min(layout.frameCount - 1, Math.floor(fFloat));
    const f1 = Math.min(layout.frameCount - 1, f0 + 1);
    const alpha = fFloat - f0;
    const off0 = f0 * vertexCount * 3;
    const off1 = f1 * vertexCount * 3;

    const invAspect = 1 / Math.max(0.05, sheetAspect);
    for (let i = 0; i < vertexCount * 3; i++) {
      const baseP = layout.frames[off0 + i] + (layout.frames[off1 + i] - layout.frames[off0 + i]) * alpha;
      const relief = (layout.creased[i] - rest[i]) * memWeight;
      // Normalize Y back to [-0.5, 0.5] unit card space (renderer scales by cardWidth x cardHeight)
      const val = baseP + relief;
      this.coarsePos[i] = (i % 3 === 1) ? val * invAspect : val;
    }

    const effSharp = 0.75 + 0.25 * clamp(sharpness, 0, 1);
    const useSubdiv = effSharp < 0.999 && (fold > 0.005 || mem > 0.005);

    let activePos: Float32Array;
    let activeUvs: Float32Array;
    let activeIdx: Uint32Array;
    let activeTriCount: number;
    let normalDotThreshold: number;

    if (useSubdiv) {
      const sub = this.ensureSubdiv();
      const sPos = this.subPos!;
      const sTmp = this.subTemp!;
      for (let i = 0; i < sub.vertexCount; i++) {
        const pa = sub.parents[i * 2] * 3;
        const pb = sub.parents[i * 2 + 1] * 3;
        sPos[i * 3] = (this.coarsePos[pa] + this.coarsePos[pb]) * 0.5;
        sPos[i * 3 + 1] = (this.coarsePos[pa + 1] + this.coarsePos[pb + 1]) * 0.5;
        sPos[i * 3 + 2] = (this.coarsePos[pa + 2] + this.coarsePos[pb + 2]) * 0.5;
      }

      // Taubin smoothing passes (λ = +0.5, μ = -0.53)
      const passes = Math.max(1, Math.round(8 * (1 - effSharp)));
      for (let p = 0; p < passes; p++) {
        this.taubinStep(sub, sPos, sTmp, 0.5);
        this.taubinStep(sub, sTmp, sPos, -0.53);
      }

      activePos = sPos;
      activeUvs = sub.uvs;
      activeIdx = sub.indices;
      activeTriCount = sub.triCount;
      normalDotThreshold = -0.4 + effSharp * 1.1;
    } else {
      activePos = this.coarsePos;
      activeUvs = uvs;
      activeIdx = indices;
      activeTriCount = triCount;
      normalDotThreshold = 0.9 - (1 - effSharp) * 0.2;
    }

    // Write unindexed triangle corners + compute facet / dihedral-blended normals
    const cornerCount = activeTriCount * 3;
    let posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    let norAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
    let uvAttr = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;

    if (!posAttr || posAttr.count !== cornerCount) {
      posAttr = new THREE.BufferAttribute(new Float32Array(cornerCount * 3), 3);
      norAttr = new THREE.BufferAttribute(new Float32Array(cornerCount * 3), 3);
      uvAttr = new THREE.BufferAttribute(new Float32Array(cornerCount * 2), 2);
      geometry.setAttribute('position', posAttr);
      geometry.setAttribute('normal', norAttr);
      geometry.setAttribute('uv', uvAttr);
      geometry.setIndex(null);
    }

    const pArr = posAttr.array as Float32Array;
    const nArr = norAttr!.array as Float32Array;
    const uArr = uvAttr!.array as Float32Array;

    // Precompute face normals & areas + smooth vertex normals
    const vCount = activePos.length / 3;
    const vNorm = new Float32Array(vCount * 3);
    const fNorm = new Float32Array(activeTriCount * 3);
    let totalArea = 0;
    let weightedIrr = 0;

    const lx = lightDir.x, ly = lightDir.y, lz = lightDir.z;

    for (let t = 0; t < activeTriCount; t++) {
      const i0 = activeIdx[t * 3];
      const i1 = activeIdx[t * 3 + 1];
      const i2 = activeIdx[t * 3 + 2];

      const ax = activePos[i0 * 3], ay = activePos[i0 * 3 + 1], az = activePos[i0 * 3 + 2];
      const bx = activePos[i1 * 3], by = activePos[i1 * 3 + 1], bz = activePos[i1 * 3 + 2];
      const cx = activePos[i2 * 3], cy = activePos[i2 * 3 + 1], cz = activePos[i2 * 3 + 2];

      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const len = Math.hypot(nx, ny, nz);
      const invL = len > 1e-8 ? 1 / len : 0;
      const fnx = nx * invL, fny = ny * invL, fnz = nz * invL;

      fNorm[t * 3] = fnx;
      fNorm[t * 3 + 1] = fny;
      fNorm[t * 3 + 2] = fnz;

      vNorm[i0 * 3] += nx; vNorm[i0 * 3 + 1] += ny; vNorm[i0 * 3 + 2] += nz;
      vNorm[i1 * 3] += nx; vNorm[i1 * 3 + 1] += ny; vNorm[i1 * 3 + 2] += nz;
      vNorm[i2 * 3] += nx; vNorm[i2 * 3 + 1] += ny; vNorm[i2 * 3 + 2] += nz;

      const area = len * 0.5;
      totalArea += area;
      const ndl = Math.max(0, fnx * lx + fny * ly + fnz * lz);
      const hemi = 0.65 + 0.35 * fny;
      weightedIrr += area * (1.3 * hemi + keyIntensity * ndl);
    }

    for (let i = 0; i < vCount; i++) {
      const k = i * 3;
      const l = Math.hypot(vNorm[k], vNorm[k + 1], vNorm[k + 2]);
      if (l > 1e-8) {
        vNorm[k] /= l; vNorm[k + 1] /= l; vNorm[k + 2] /= l;
      } else {
        vNorm[k + 2] = 1;
      }
    }

    for (let t = 0; t < activeTriCount; t++) {
      const fnx = fNorm[t * 3], fny = fNorm[t * 3 + 1], fnz = fNorm[t * 3 + 2];
      for (let c = 0; c < 3; c++) {
        const vi = activeIdx[t * 3 + c];
        const ci = t * 3 + c;
        pArr[ci * 3] = activePos[vi * 3];
        pArr[ci * 3 + 1] = activePos[vi * 3 + 1];
        pArr[ci * 3 + 2] = activePos[vi * 3 + 2];
        uArr[ci * 2] = activeUvs[vi * 2];
        uArr[ci * 2 + 1] = activeUvs[vi * 2 + 1];

        const vnx = vNorm[vi * 3], vny = vNorm[vi * 3 + 1], vnz = vNorm[vi * 3 + 2];
        const dot = fnx * vnx + fny * vny + fnz * vnz;
        if (dot >= normalDotThreshold) {
          nArr[ci * 3] = vnx; nArr[ci * 3 + 1] = vny; nArr[ci * 3 + 2] = vnz;
        } else {
          nArr[ci * 3] = fnx; nArr[ci * 3 + 1] = fny; nArr[ci * 3 + 2] = fnz;
        }
      }
    }

    posAttr.needsUpdate = true;
    norAttr!.needsUpdate = true;
    uvAttr!.needsUpdate = true;

    return totalArea > 1e-6 ? weightedIrr / totalArea : Math.PI;
  }

  private taubinStep(sub: SubdivTopology, src: Float32Array, dst: Float32Array, factor: number): void {
    const { vertexCount, adjOffsets, adjNeighbors } = sub;
    for (let i = 0; i < vertexCount; i++) {
      const start = adjOffsets[i];
      const end = adjOffsets[i + 1];
      const deg = end - start;
      const k = i * 3;
      if (deg === 0) {
        dst[k] = src[k]; dst[k + 1] = src[k + 1]; dst[k + 2] = src[k + 2];
        continue;
      }
      let ax = 0, ay = 0, az = 0;
      for (let j = start; j < end; j++) {
        const nk = adjNeighbors[j] * 3;
        ax += src[nk]; ay += src[nk + 1]; az += src[nk + 2];
      }
      const inv = 1 / deg;
      dst[k] = src[k] + (ax * inv - src[k]) * factor;
      dst[k + 1] = src[k + 1] + (ay * inv - src[k + 1]) * factor;
      dst[k + 2] = src[k + 2] + (az * inv - src[k + 2]) * factor;
    }
  }
}
