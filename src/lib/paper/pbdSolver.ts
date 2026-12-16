import { clamp, smooth } from '@/lib/motion';
import type { PaperBakeLayout, PaperSheetData } from './types';

const COMPRESS_STEPS = 200;
const KEYFRAME_STRIDE = 4; // frame 0 + every 4th step = 51 keyframes
const PBD_ITERS = 14;
const RELAX_STEPS = 60;

/**
 * Position-Based Dynamics (PBD) paper crumple solver:
 *  - 200 compression steps inside a shrinking ellipsoid [0.95, 1.0, 0.85]
 *  - Verlet momentum + Z-buckling along crease guides
 *  - Bending constraints (crease-weighted + plastic shortening)
 *  - Inextensible structural edge springs
 *  - Ellipsoidal shell clamping + non-adjacent repulsion
 *  - Stores 51 keyframes, then runs 60 relaxation steps for permanent `creased` relief.
 */
export function bakePaperLayout(sheet: PaperSheetData, foldSharpness: number): PaperBakeLayout {
  const { vertexCount, rest, edges, bends, buckleZ, shortSide, avgEdge } = sheet;
  const effSharp = 0.75 + 0.25 * clamp(foldSharpness, 0, 1);
  const bendGlobal = 0.5 * (1 - 0.5 * effSharp);

  const pos = new Float32Array(rest);
  const prev = new Float32Array(rest);
  const bendRest = new Float32Array(bends.length);
  for (let i = 0; i < bends.length; i++) bendRest[i] = bends[i].restLen;

  let maxR = 0.5;
  for (let i = 0; i < vertexCount; i++) {
    const r = Math.hypot(rest[i * 3], rest[i * 3 + 1]);
    if (r > maxR) maxR = r;
  }

  const rStart = 1.05 * maxR;
  const rEnd = shortSide * 0.175;
  const maxVel = 0.2 * avgEdge;
  const minSep = 0.012 * shortSide;
  const minSepSq = minSep * minSep;
  const restSkipSq = 5.0 * avgEdge * avgEdge;

  const frameCount = Math.floor(COMPRESS_STEPS / KEYFRAME_STRIDE) + 1; // 51
  const frames = new Float32Array(frameCount * vertexCount * 3);
  frames.set(pos, 0);

  // Spatial hash buffers for O(n) self-repulsion broad-phase (zero per-step allocations)
  const HASH_SIZE = 4096;
  const HASH_MASK = HASH_SIZE - 1;
  const cellHead = new Int32Array(HASH_SIZE);
  const cellNext = new Int32Array(vertexCount);
  const invCell = 1 / Math.max(minSep, 1e-4);

  const solveSpring = (a: number, b: number, targetLen: number, stiffness: number) => {
    const ia = a * 3;
    const ib = b * 3;
    const dx = pos[ib] - pos[ia];
    const dy = pos[ib + 1] - pos[ia + 1];
    const dz = pos[ib + 2] - pos[ia + 2];
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-6) return;
    const diff = ((d - targetLen) / d) * 0.5 * stiffness;
    const ox = dx * diff;
    const oy = dy * diff;
    const oz = dz * diff;
    pos[ia] += ox; pos[ia + 1] += oy; pos[ia + 2] += oz;
    pos[ib] -= ox; pos[ib + 1] -= oy; pos[ib + 2] -= oz;
  };

  let kfIdx = 1;
  for (let step = 1; step <= COMPRESS_STEPS; step++) {
    const t = step / COMPRESS_STEPS;
    const shellR = rStart + (rEnd - rStart) * smooth(t);
    const rxShell = shellR * 0.95;
    const ryShell = shellR * 1.0;
    const rzShell = shellR * 0.85;
    const buckleAmp = step <= 40 ? (1 - step / 40) * 0.008 * shortSide : 0;

    // 1. Verlet integration (clamped velocity) + initial Z-buckling
    for (let i = 0; i < vertexCount; i++) {
      const k = i * 3;
      let vx = (pos[k] - prev[k]) * 0.86;
      let vy = (pos[k + 1] - prev[k + 1]) * 0.86;
      let vz = (pos[k + 2] - prev[k + 2]) * 0.86;
      const vLen = Math.hypot(vx, vy, vz);
      if (vLen > maxVel) {
        const s = maxVel / vLen;
        vx *= s; vy *= s; vz *= s;
      }
      prev[k] = pos[k];
      prev[k + 1] = pos[k + 1];
      prev[k + 2] = pos[k + 2];
      pos[k] += vx;
      pos[k + 1] += vy;
      pos[k + 2] += vz + buckleZ[i] * buckleAmp;
    }

    // 2. PBD constraint projection iterations
    for (let iter = 0; iter < PBD_ITERS; iter++) {
      // Bending constraints
      for (let i = 0; i < bends.length; i++) {
        const b = bends[i];
        solveSpring(b.a, b.b, bendRest[i], b.stiffness * bendGlobal);
      }

      // Ellipsoidal confining shell (50% radial pull-back)
      for (let i = 0; i < vertexCount; i++) {
        const k = i * 3;
        const ex = pos[k] / rxShell;
        const ey = pos[k + 1] / ryShell;
        const ez = pos[k + 2] / rzShell;
        const q = Math.hypot(ex, ey, ez);
        if (q > 1) {
          const pull = 1 - 0.5 * (1 - 1 / q);
          pos[k] *= pull;
          pos[k + 1] *= pull;
          pos[k + 2] *= pull;
        }
      }

      // Inextensible structural edge springs
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        solveSpring(e.a, e.b, e.restLen, 1.0);
      }

      // Self-repulsion at mid & final sub-step using 3D spatial hash broad-phase
      // (replaces O(n^2) all-pairs check with O(n) 27-cell neighborhood lookup).
      if (iter === 6 || iter === PBD_ITERS - 1) {
        cellHead.fill(-1);
        for (let i = 0; i < vertexCount; i++) {
          const ki = i * 3;
          const cx = Math.floor(pos[ki] * invCell);
          const cy = Math.floor(pos[ki + 1] * invCell);
          const cz = Math.floor(pos[ki + 2] * invCell);
          const h = ((cx * 73856093) ^ (cy * 19349663) ^ (cz * 83492791)) & HASH_MASK;
          cellNext[i] = cellHead[h];
          cellHead[h] = i;
        }

        for (let i = 0; i < vertexCount; i++) {
          const ki = i * 3;
          const rix = rest[ki], riy = rest[ki + 1];
          const pix = pos[ki], piy = pos[ki + 1], piz = pos[ki + 2];
          const cx = Math.floor(pix * invCell);
          const cy = Math.floor(piy * invCell);
          const cz = Math.floor(piz * invCell);

          for (let ox = -1; ox <= 1; ox++) {
            const hx = (cx + ox) * 73856093;
            for (let oy = -1; oy <= 1; oy++) {
              const hxy = hx ^ ((cy + oy) * 19349663);
              for (let oz = -1; oz <= 1; oz++) {
                const h = (hxy ^ ((cz + oz) * 83492791)) & HASH_MASK;
                for (let j = cellHead[h]; j !== -1; j = cellNext[j]) {
                  if (j <= i) continue;
                  const kj = j * 3;
                  const rdx = rest[kj] - rix;
                  const rdy = rest[kj + 1] - riy;
                  if (rdx * rdx + rdy * rdy < restSkipSq) continue;
                  const dx = pos[kj] - pos[ki];
                  const dy = pos[kj + 1] - pos[ki + 1];
                  const dz = pos[kj + 2] - pos[ki + 2];
                  const d2 = dx * dx + dy * dy + dz * dz;
                  if (d2 > 1e-10 && d2 < minSepSq) {
                    const d = Math.sqrt(d2);
                    const push = ((minSep - d) / d) * 0.45;
                    pos[ki] -= dx * push; pos[ki + 1] -= dy * push; pos[ki + 2] -= dz * push;
                    pos[kj] += dx * push; pos[kj + 1] += dy * push; pos[kj + 2] += dz * push;
                  }
                }
              }
            }
          }
        }
      }
    }

    // 3. Plastic bending memory: shorten rest length by 10% when folded < 85%
    for (let i = 0; i < bends.length; i++) {
      const b = bends[i];
      const ia = b.a * 3, ib = b.b * 3;
      const d = Math.hypot(pos[ib] - pos[ia], pos[ib + 1] - pos[ia + 1], pos[ib + 2] - pos[ia + 2]);
      if (d < 0.85 * bendRest[i]) {
        bendRest[i] += (d - bendRest[i]) * 0.1;
      }
    }

    if (step % KEYFRAME_STRIDE === 0 && kfIdx < frameCount) {
      frames.set(pos, kfIdx * vertexCount * 3);
      kfIdx++;
    }
  }

  // 4. Relaxation (60 steps) -> permanent `creased` paper relief
  const creased = new Float32Array(pos);
  for (let step = 0; step < RELAX_STEPS; step++) {
    for (let i = 0; i < vertexCount; i++) {
      const k = i * 3;
      creased[k] += (rest[k] - creased[k]) * 0.2;
      creased[k + 1] += (rest[k + 1] - creased[k + 1]) * 0.2;
      creased[k + 2] += (rest[k + 2] - creased[k + 2]) * 0.05;
    }
    for (let i = 0; i < bends.length; i++) {
      const b = bends[i];
      const ia = b.a * 3, ib = b.b * 3;
      const dx = creased[ib] - creased[ia];
      const dy = creased[ib + 1] - creased[ia + 1];
      const dz = creased[ib + 2] - creased[ia + 2];
      const d = Math.hypot(dx, dy, dz);
      if (d > 1e-6) {
        const diff = ((d - bendRest[i]) / d) * 0.5 * 0.75 * b.stiffness;
        creased[ia] += dx * diff; creased[ia + 1] += dy * diff; creased[ia + 2] += dz * diff;
        creased[ib] -= dx * diff; creased[ib + 1] -= dy * diff; creased[ib + 2] -= dz * diff;
      }
    }
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const ia = e.a * 3, ib = e.b * 3;
      const dx = creased[ib] - creased[ia];
      const dy = creased[ib + 1] - creased[ia + 1];
      const dz = creased[ib + 2] - creased[ia + 2];
      const d = Math.hypot(dx, dy, dz);
      if (d > 1e-6) {
        const diff = ((d - e.restLen) / d) * 0.5;
        creased[ia] += dx * diff; creased[ia + 1] += dy * diff; creased[ia + 2] += dz * diff;
        creased[ib] -= dx * diff; creased[ib + 1] -= dy * diff; creased[ib + 2] -= dz * diff;
      }
    }
  }

  return { frames, frameCount, creased };
}
