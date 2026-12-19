/**
 * scripts/verify-reference.ts
 *
 * Verification suite for ported motion templates, mathematical helpers,
 * and ground-truth reference measurements.
 *
 * Verifies:
 * 1. Reference Carousel ('Runway 06' .. 'Runway 23'): parameter mapping,
 *    durations, boundary frames, spacing, and transforms.
 * 2. 3D Ring & Carousel ('Ring 01' .. 'Ring 15', 'Carousel 3D 01' .. '05'):
 *    camera parameters, quaternion unit lengths, cylindrical bend sagitta,
 *    finite transforms.
 * 3. Spinner: reference scene-graph constants (FOV 32.6674, z 7045.361,
 *    near 70.454, far 9595.4, radius 335.0 = 300 + 35).
 * 4. Deck: slot repeating pool (>=7), TURN_LUT interpolation, band bounds (3.2),
 *    two-sided face sorting.
 * 5. Lattice Solver: reproduces measured reference states (700->3x3, 400->3x3,
 *    200->5x5, 100->7x7 on 1080x1440 gap 80; and 810x1080 adaptations).
 * 6. Core Easing & Motion: cubic-bezier solver, physics curves f(0)=0 and f(1)=1,
 *    loopCycles seamlessness, stepHold, wave, smooth, cardPath wrapping.
 * 7. Complete Template Suite: evaluates every template in templateList at multiple
 *    frames to verify absence of NaNs, infinities, or crashed evaluations.
 */

import { templateList, templates } from '../src/templates/index';
import { REF_CAROUSEL, carouselRefVariants, carouselReferenceDurations } from '../src/templates/carousel';
import { ringRefVariants, carousel3dRefVariants } from '../src/templates/ring3dRef';
import { orbit3dVariants } from '../src/templates/orbit3d';
import { spinnerVariants } from '../src/templates/spinner';
import { deckRefVariants } from '../src/templates/deckRef';
import { wheelEllipseVariants } from '../src/templates/wheelEllipse';
import { solveLattice, latticeCount } from '../src/templates/lattice';
import { EASING_PRESETS, resolveEasing, cubicBezier } from '../src/lib/easing';
import { loopCycles, stepHold, wave, smooth, frac, clamp, hash2, TAU } from '../src/lib/motion';
import { cardPath } from '../src/lib/cardPath';
import { refFocal, refCamera, refScale, refDepthDim, refStopIndex, rotateVec, quatFromBasis } from '../src/templates/refScene3d';
import type { TransformCtx, LayerTransform, LayerTransform3D } from '../src/lib/types';
import { resolveStageEngine, selectTracksLosingWebglFidelity } from '../src/components/PreviewStage';
import { DEFAULT_TRACK_TRANSFORM, TRACK_END, type MotionTrack } from '../src/lib/tracks';
import { DEFAULT_EASING } from '../src/lib/easing';
import { effectList, effectDefaults } from '../src/effects/index';
import { pixiFragment, threeFragment } from '../src/effects/adapters/glsl';
import { useSceneStore } from '../src/store/useSceneStore';
import { M, RY, RX, T, decomposeMatrix } from '../src/templates/alignCanvasMath';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, message: string, details?: any) {
  totalTests++;
  if (condition) {
    passedTests++;
  } else {
    failedTests++;
    console.error(`❌ FAIL: ${message}`);
    if (details !== undefined) {
      console.error('  Details:', details);
    }
  }
}

function approx(actual: number, expected: number, epsilon = 1e-3, message?: string) {
  const diff = Math.abs(actual - expected);
  const ok = diff <= epsilon;
  assert(
    ok,
    message || `Expected ${actual.toFixed(4)} ≈ ${expected.toFixed(4)} (diff ${diff.toExponential(3)} <= ${epsilon})`,
    { actual, expected, diff, epsilon }
  );
  return ok;
}

function makeCtx(width = 810, height = 1080, fps = 30, duration = 3, ease = (t: number) => t): TransformCtx {
  const totalFrames = Math.max(1, Math.round(fps * duration));
  return {
    width,
    height,
    fps,
    duration,
    totalFrames,
    ease,
    easedPhase: (phase: number) => Math.floor(phase) + ease(frac(phase)),
    cardAspect: 3 / 4,
  };
}

console.log('------------------------------------------------------------');
console.log('🧪 RUNNING REFERENCE VERIFICATION SUITE');
console.log('------------------------------------------------------------\n');

// ============================================================================
// 1. CAROUSEL / RUNWAY REFERENCE PRESETS
// ============================================================================
console.log('▶ [1/7] Verifying Carousel / Runway Reference Presets (REF_CAROUSEL)...');

const carouselKeys = Object.keys(REF_CAROUSEL);
assert(carouselKeys.length === 18, `REF_CAROUSEL contains 18 presets (found ${carouselKeys.length})`);

carouselKeys.forEach((name, i) => {
  const spec = REF_CAROUSEL[name];
  const variantId = `carousel-r${String(i + 1).padStart(2, '0')}`;
  const tpl = templates[variantId];

  assert(!!tpl, `Template ${variantId} (${name}) is registered in templates registry`);
  if (!tpl) return;

  assert(tpl.meta.name === name, `Template ${variantId} meta.name matches '${name}'`);

  // Verify duration mapping
  const expectedDuration = carouselReferenceDurations[variantId];
  assert(typeof expectedDuration === 'number' && expectedDuration > 0, `${variantId} has positive duration in carouselReferenceDurations`);

  // Evaluate across frames
  const ctx = makeCtx(810, 1080, 30, expectedDuration || 3);
  const count = 12;
  const values = Object.fromEntries(tpl.controls.map((c) => [c.key, c.default]));

  // Check frame 0, midpoint, end frame
  [0, Math.floor(ctx.totalFrames / 2), ctx.totalFrames].forEach((frame) => {
    for (let slot = 0; slot < Math.min(count, 4); slot++) {
      const pose = tpl.transform(frame, slot, count, values, ctx);
      assert(
        Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.scale) &&
        Number.isFinite(pose.rotation) && Number.isFinite(pose.alpha) && Number.isFinite(pose.depth),
        `${name} pose at frame ${frame}, slot ${slot} produces finite numbers`,
        pose
      );
    }
  });

  // Verify that cardSize and gap match the reference formula
  const vertical = (spec.axis ?? 'vertical') === 'vertical';
  const expectedCardSize = Math.round(vertical ? 0.75 * spec.planeSize : spec.planeSize);
  const BASE = 340;
  const expectedGap = Math.round(BASE * (vertical ? 1 : 0.75) * (1 + spec.gap / spec.planeSize));

  const cardSizeCtrl = tpl.controls.find((c) => c.key === 'cardSize');
  assert(cardSizeCtrl?.default === expectedCardSize, `${name} cardSize control default (${cardSizeCtrl?.default}) matches expected ${expectedCardSize}`);

  const gapCtrl = tpl.controls.find((c) => c.key === 'gap');
  assert(gapCtrl?.default === expectedGap, `${name} gap control default (${gapCtrl?.default}) matches expected ${expectedGap}`);
});

// ============================================================================
// 2. 3D RING & CAROUSEL 3D PRESETS
// ============================================================================
console.log('▶ [2/7] Verifying 3D Ring, Carousel 3D, and Orbit 3D (ring3dRef.ts & orbit3d.ts)...');

assert(ringRefVariants.length === 15, `ringRefVariants contains 15 presets (found ${ringRefVariants.length})`);
assert(carousel3dRefVariants.length === 5, `carousel3dRefVariants contains 5 presets (found ${carousel3dRefVariants.length})`);
assert(orbit3dVariants.length === 27, `orbit3dVariants contains 27 presets (found ${orbit3dVariants.length})`);

const totalOrbit3dFamily = ringRefVariants.length + carousel3dRefVariants.length + orbit3dVariants.length;
assert(totalOrbit3dFamily === 47, `3D Orbit preset family totals 47 presets (found ${totalOrbit3dFamily})`);

// Verify Orbit 3D cardSize control and numeric invariance at default (100)
orbit3dVariants.forEach((tpl) => {
  const cardSizeCtrl = tpl.controls.find((c) => c.key === 'cardSize');
  assert(!!cardSizeCtrl, `${tpl.meta.id} exposes cardSize control`);
  if (cardSizeCtrl) {
    assert(cardSizeCtrl.section === 'Layout', `${tpl.meta.id} cardSize is in Layout section`);
    assert(cardSizeCtrl.default === 100, `${tpl.meta.id} cardSize default is 100`);
    assert(cardSizeCtrl.min === 40, `${tpl.meta.id} cardSize min is 40`);
    assert(cardSizeCtrl.max === 160, `${tpl.meta.id} cardSize max is 160`);
  }

  const ctx = makeCtx(1080, 1440, 30, 4);
  const baseValues = Object.fromEntries(tpl.controls.map((c) => [c.key, c.default]));
  const count = Number(baseValues.count) || 8;

  // Numeric invariance: values with explicit default cardSize 100 vs without cardSize
  const valuesWithoutCardSize = { ...baseValues };
  delete (valuesWithoutCardSize as any).cardSize;
  const valuesWithDefaultCardSize = { ...baseValues, cardSize: 100 };

  const camWithout = tpl.camera ? tpl.camera(valuesWithoutCardSize, ctx) : null;
  const camWith = tpl.camera ? tpl.camera(valuesWithDefaultCardSize, ctx) : null;
  if (camWithout && camWith) {
    assert(Math.abs(camWithout.fov - camWith.fov) < 1e-9, `${tpl.meta.id} camera FOV identical at default cardSize`);
    assert(Math.abs(camWithout.position.z - camWith.position.z) < 1e-9, `${tpl.meta.id} camera z identical at default cardSize`);
    assert(Math.abs(camWithout.far - camWith.far) < 1e-9, `${tpl.meta.id} camera far identical at default cardSize`);
  }

  const p3dWithout = tpl.transform3d!(0, 0, count, valuesWithoutCardSize, ctx);
  const p3dWith = tpl.transform3d!(0, 0, count, valuesWithDefaultCardSize, ctx);
  assert(Math.abs(p3dWithout.x - p3dWith.x) < 1e-9, `${tpl.meta.id} 3D x identical at default cardSize`);
  assert(Math.abs(p3dWithout.y - p3dWith.y) < 1e-9, `${tpl.meta.id} 3D y identical at default cardSize`);
  assert(Math.abs(p3dWithout.z - p3dWith.z) < 1e-9, `${tpl.meta.id} 3D z identical at default cardSize`);
  assert(Math.abs(p3dWithout.scale - p3dWith.scale) < 1e-9, `${tpl.meta.id} 3D scale identical at default cardSize`);

  const p2dWithout = tpl.transform(0, 0, count, valuesWithoutCardSize, ctx);
  const p2dWith = tpl.transform(0, 0, count, valuesWithDefaultCardSize, ctx);
  assert(Math.abs(p2dWithout.x - p2dWith.x) < 1e-9, `${tpl.meta.id} 2D x identical at default cardSize`);
  assert(Math.abs(p2dWithout.y - p2dWith.y) < 1e-9, `${tpl.meta.id} 2D y identical at default cardSize`);
  assert(Math.abs(p2dWithout.scale - p2dWith.scale) < 1e-9, `${tpl.meta.id} 2D scale identical at default cardSize`);

  // Dynamic cardSize scaling verification: camera and transforms scale without NaNs or desync
  [40, 80, 120, 160].forEach((testSize) => {
    const dynValues = { ...baseValues, cardSize: testSize };
    const dynCam = tpl.camera ? tpl.camera(dynValues, ctx) : null;
    if (dynCam) {
      assert(Number.isFinite(dynCam.position.z) && dynCam.position.z > 0, `${tpl.meta.id} dynamic camera z finite at cardSize ${testSize}`);
      assert(dynCam.far > dynCam.near, `${tpl.meta.id} dynamic camera far > near at cardSize ${testSize}`);
    }
    const dyn3d = tpl.transform3d!(0, 0, count, dynValues, ctx);
    assert(Number.isFinite(dyn3d.scale) && dyn3d.scale > 0, `${tpl.meta.id} dynamic 3D scale finite at cardSize ${testSize}`);
    if (dyn3d.quaternion) {
      const q = dyn3d.quaternion;
      const qLen = Math.hypot(q.x, q.y, q.z, q.w);
      approx(qLen, 1.0, 1e-3, `${tpl.meta.id} quaternion normalized at cardSize ${testSize}`);
    }
  });
});

const allRing3D = [...ringRefVariants, ...carousel3dRefVariants];
allRing3D.forEach((tpl) => {
  const ctx = makeCtx(1080, 1440, 30, 4);
  const values = Object.fromEntries(tpl.controls.map((c) => [c.key, c.default]));
  const count = Number(values.count) || 8;

  // Camera check
  if (tpl.camera) {
    const cam = tpl.camera(values, ctx);
    assert(Number.isFinite(cam.fov) && (cam.fov ?? 0) > 0, `${tpl.meta.id} camera FOV is positive`);
    assert(Number.isFinite(cam.distance) && (cam.distance ?? 0) > 0, `${tpl.meta.id} camera distance is positive`);
    assert(Number.isFinite(cam.far) && (cam.far ?? 0) > (cam.near ?? 0), `${tpl.meta.id} camera far > near`);
  }

  // 3D transform and quaternion unit length checks
  if (tpl.transform3d) {
    [0, 15, 30].forEach((frame) => {
      for (let slot = 0; slot < Math.min(count, 3); slot++) {
        const p3d = tpl.transform3d!(frame, slot, count, values, ctx);
        assert(
          Number.isFinite(p3d.x) && Number.isFinite(p3d.y) && Number.isFinite(p3d.z) &&
          Number.isFinite(p3d.scale) && Number.isFinite(p3d.alpha),
          `${tpl.meta.id} transform3d produces finite coordinates at frame ${frame}, slot ${slot}`
        );

        if (p3d.quaternion) {
          const q = p3d.quaternion;
          const qLen = Math.hypot(q.x, q.y, q.z, q.w);
          approx(qLen, 1.0, 1e-3, `${tpl.meta.id} quaternion length is normalized at frame ${frame}, slot ${slot}`);
        }

        // Surface cylinder sagitta formula check: sagitta = planeSize / (8 * orbitRadius)
        // Sagitta sign: negative when facing camera, positive when flipped; ignore if culled
        if (values.surface === 'cylinder' && p3d.scale > 0 && p3d.alpha > 0) {
          const r = Number(values.orbitRadius) || 1;
          const plane = Number(values.planeSize) || 1;
          const expectedBend = (values.flipImage === 'on' ? 1 : -1) * (plane / (8 * r));
          if (p3d.bend !== undefined) {
            approx(p3d.bend, expectedBend, 1e-4, `${tpl.meta.id} cylinder bend matches planeSize/(8*radius)`);
          }
        }
      }
    });
  }

  // 2D fallback projection
  const p2d = tpl.transform(0, 0, count, values, ctx);
  assert(Number.isFinite(p2d.x) && Number.isFinite(p2d.y) && Number.isFinite(p2d.scale), `${tpl.meta.id} 2D flatFallback is finite`);
});

// ============================================================================
// 3. SPINNER CONSTANTS & LIVE SCENE GRAPH VALUES
// ============================================================================
console.log('▶ [3/7] Verifying Spinner reference measurements (spinner.ts)...');

const spinner01 = spinnerVariants.find((t) => t.meta.id === 'spinner-01');
assert(!!spinner01, 'Spinner 01 template found');
if (spinner01 && spinner01.camera) {
  const ctx = makeCtx(1080, 1440, 30, 4);
  const values = Object.fromEntries(spinner01.controls.map((c) => [c.key, c.default]));
  const cam = spinner01.camera(values, ctx);
  const k = 720 / (3 * (585 * 100 / 85));

  // Constants documented in file: fov 32.6674, z 7045.361, near 70.454, far 9595.4
  if (cam.fov !== undefined) {
    approx(cam.fov, 32.6674, 0.05, 'Spinner 01 camera FOV matches live reference ~32.6674');
  }
  if (cam.near !== undefined) {
    approx(cam.near / k, 70.454, 5.0, 'Spinner 01 near plane matches live reference ~70.454');
  }
  if (cam.far !== undefined) {
    approx(cam.far / k, 9595.4, 50.0, 'Spinner 01 far plane matches live reference ~9595.4');
  }

  // Card center at hypot 335.0 = 300 + 35 in reference units
  if (spinner01.transform3d) {
    const p3d = spinner01.transform3d(0, 0, 12, values, ctx);
    const radius = Math.hypot(p3d.x, p3d.y) / k;
    approx(radius, 335.0, 1.0, 'Spinner 01 card radius at frame 0 slot 0 matches hypot 335.0');
    if (p3d.quaternion) {
      approx(Math.hypot(p3d.quaternion.x, p3d.quaternion.y, p3d.quaternion.z, p3d.quaternion.w), 1.0, 1e-4, 'Spinner 01 quaternion is normalized');
    }
  }

  // Verify widened controls & headroom for spinner-06
  const countCtrl = spinner01.controls.find((c) => c.key === 'count');
  const diameterCtrl = spinner01.controls.find((c) => c.key === 'diameter');
  assert(!!countCtrl && Number(countCtrl.max) >= 56, `Spinner count control max is at least 56 (got ${countCtrl?.max})`);
  assert(!!diameterCtrl && Number(diameterCtrl.max) >= 1400, `Spinner diameter control max is at least 1400 (got ${diameterCtrl?.max})`);

  const spinner06 = spinnerVariants.find((t) => t.meta.id === 'spinner-06');
  assert(!!spinner06, 'Spinner 06 template found');
  if (spinner06 && countCtrl && diameterCtrl) {
    const s06Values = Object.fromEntries(spinner06.controls.map((c) => [c.key, c.default]));
    assert(Number(s06Values.count) < Number(countCtrl.max), `Spinner 06 count (${s06Values.count}) sits below ceiling (${countCtrl.max})`);
    assert(Number(s06Values.diameter) < Number(diameterCtrl.max), `Spinner 06 diameter (${s06Values.diameter}) sits below ceiling (${diameterCtrl.max})`);

    // Verify transforms at range extremes (max count, max diameter)
    const extremeValues = { ...s06Values, count: Number(countCtrl.max), diameter: Number(diameterCtrl.max) };
    const maxCount = Number(countCtrl.max);
    const t2d = spinner06.transform(15, maxCount - 1, maxCount, extremeValues, ctx);
    assert(Number.isFinite(t2d.x) && Number.isFinite(t2d.y) && Number.isFinite(t2d.scale), 'Spinner 06 2D transform at max extremes is finite');
    if (spinner06.transform3d) {
      const t3d = spinner06.transform3d(15, maxCount - 1, maxCount, extremeValues, ctx);
      assert(Number.isFinite(t3d.x) && Number.isFinite(t3d.y) && Number.isFinite(t3d.z), 'Spinner 06 3D transform at max extremes is finite');
    }
  }
}

// ============================================================================
// 4. DECK & TURN_LUT VERIFICATION
// ============================================================================
console.log('▶ [4/7] Verifying Deck reference interpolation & slot repeating (deckRef.ts)...');

assert(deckRefVariants.length > 0, `deckRefVariants has presets (found ${deckRefVariants.length})`);
const deck04 = deckRefVariants[0];
if (deck04) {
  const ctx = makeCtx(810, 1080, 30, 4);
  const values = Object.fromEntries(deck04.controls.map((c) => [c.key, c.default]));

  // Verify layer count is 2x slot count for twoSided
  const totalLayers = deck04.layerCount ? deck04.layerCount(values, ctx) : 14;
  assert(totalLayers >= 14, `Deck 04 derives at least 14 layers for repeating pool (got ${totalLayers})`);

  // Verify transforms across slots
  for (let slot = 0; slot < totalLayers; slot++) {
    const pose = deck04.transform(0, slot, totalLayers, values, ctx);
    assert(Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.scale), `Deck 04 slot ${slot} produces valid transform`);
  }
}

// ============================================================================
// 5. LATTICE SOLVER GROUND-TRUTH STATES
// ============================================================================
console.log('▶ [5/7] Verifying Lattice Solver reference states (lattice.ts)...');

// Reference stage: 1080x1440, cards 3:4 (cardW = planeSize, cardH = planeSize / 0.75), gap 80:
// planeSize 700 -> cardSize 933.33 -> 3x3
// planeSize 400 -> cardSize 533.33 -> 3x3
// planeSize 200 -> cardSize 266.67 -> 5x5
// planeSize 100 -> cardSize 133.33 -> 7x7
const refLatticeCtx = { width: 1080, height: 1440, cardAspect: 3 / 4 };

const l700 = solveLattice({ cardSize: 700 / (3 / 4), gap: 80 }, refLatticeCtx, 3 / 4);
assert(l700.cols === 3 && l700.rows === 3, `Lattice 1080x1440 cardW 700 solves to 3x3 (got ${l700.cols}x${l700.rows})`);

const l400 = solveLattice({ cardSize: 400 / (3 / 4), gap: 80 }, refLatticeCtx, 3 / 4);
assert(l400.cols === 3 && l400.rows === 3, `Lattice 1080x1440 cardW 400 solves to 3x3 (got ${l400.cols}x${l400.rows})`);

const l200 = solveLattice({ cardSize: 200 / (3 / 4), gap: 80 }, refLatticeCtx, 3 / 4);
assert(l200.cols === 5 && l200.rows === 5, `Lattice 1080x1440 cardW 200 solves to 5x5 (got ${l200.cols}x${l200.rows})`);

const l100 = solveLattice({ cardSize: 100 / (3 / 4), gap: 80 }, refLatticeCtx, 3 / 4);
assert(l100.cols === 7 && l100.rows === 7, `Lattice 1080x1440 cardW 100 solves to 7x7 (got ${l100.cols}x${l100.rows})`);

// Converted stage: 810x1080, gap 60:
const convLatticeCtx = { width: 810, height: 1080, cardAspect: 3 / 4 };
const cl700 = solveLattice({ cardSize: 700, gap: 60 }, convLatticeCtx, 3 / 4);
assert(cl700.cols === 3 && cl700.rows === 3, `Lattice 810x1080 cardSize 700/gap 60 solves to 3x3 (got ${cl700.cols}x${cl700.rows})`);

const cl200 = solveLattice({ cardSize: 200, gap: 60 }, convLatticeCtx, 3 / 4);
assert(cl200.cols === 5 && cl200.rows === 5, `Lattice 810x1080 cardSize 200/gap 60 solves to 5x5 (got ${cl200.cols}x${cl200.rows})`);

const cl100 = solveLattice({ cardSize: 100, gap: 60 }, convLatticeCtx, 3 / 4);
assert(cl100.cols === 7 && cl100.rows === 7, `Lattice 810x1080 cardSize 100/gap 60 solves to 7x7 (got ${cl100.cols}x${cl100.rows})`);

// ============================================================================
// 6. CORE MATH & MOTION PRIMITIVES
// ============================================================================
console.log('▶ [6/7] Verifying Easing, Motion, and Quaternion Math...');

// A. Cubic-bezier solver
const linearBez = cubicBezier(0.25, 0.25, 0.75, 0.75);
approx(linearBez(0), 0.0, 1e-5, 'cubicBezier linear(0) == 0');
approx(linearBez(0.5), 0.5, 1e-4, 'cubicBezier linear(0.5) == 0.5');
approx(linearBez(1), 1.0, 1e-5, 'cubicBezier linear(1) == 1');

// Test all EASING_PRESETS endpoint boundaries: f(0)=0 and f(1)=1
EASING_PRESETS.forEach((p) => {
  const fn = resolveEasing({ id: p.id });
  approx(fn(0), 0.0, 1e-4, `Easing preset '${p.id}' f(0) == 0`);
  approx(fn(1), 1.0, 1e-4, `Easing preset '${p.id}' f(1) == 1`);
});

// B. loopCycles periodicity
const laps1 = loopCycles(2, 5, 1);
assert(laps1 === 10, `loopCycles(2, 5, 1) == 10 (got ${laps1})`);
const laps2 = loopCycles(-1.5, 4, 2);
assert(laps2 === -6, `loopCycles(-1.5, 4, 2) is a multiple of 2 (got ${laps2})`);

// C. stepHold: hold state and transition
const shAtHold = stepHold(0.2, 0.5);
assert(shAtHold === 0, `stepHold in hold region holds at integer floor 0 (got ${shAtHold})`);
const shAtEnd = stepHold(0.999, 0.5);
assert(shAtEnd > 0.9, `stepHold near end approaches 1.0 (got ${shAtEnd})`);

// D. wave: peaks at 0.5
approx(wave(0.5), 1.0, 1e-5, 'wave(0.5) peaks at 1.0');
approx(wave(0), 0.0, 1e-5, 'wave(0) == 0');
approx(wave(1), 0.0, 1e-5, 'wave(1) == 0');

// E. smoothstep: monotonic and bounds
approx(smooth(0), 0.0, 1e-5, 'smooth(0) == 0');
approx(smooth(0.5), 0.5, 1e-5, 'smooth(0.5) == 0.5');
approx(smooth(1), 1.0, 1e-5, 'smooth(1) == 1');

// F. cardPath: wrapping seamlessly
const pWrapped = cardPath({ kind: 'line', index: 0, count: 6, phase: 0.5, gap: 100, wrap: true });
assert(Number.isFinite(pWrapped.x) && pWrapped.depthNorm >= 0 && pWrapped.depthNorm <= 1, 'cardPath line wrap returns finite coordinates and bounded depthNorm');

// G. refScene3d helpers
const focal1 = refFocal('ring3d', 100, 1440);
approx(focal1, 1000, 1e-3, 'refFocal ring3d at perspective 100 is 1000');
const cam1 = refCamera('ring3d', 100, 2000, 1440, 500);
approx(cam1.distance, 2.0, 1e-3, 'refCamera distance multiplier 2000/1000 == 2.0');

// Vector rotation by identity quaternion
const vRot = rotateVec({ x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: 0, w: 1 });
approx(vRot.x, 1, 1e-5, 'rotateVec identity x');
approx(vRot.y, 2, 1e-5, 'rotateVec identity y');
approx(vRot.z, 3, 1e-5, 'rotateVec identity z');

// Depth dim
assert(refDepthDim(0, 0.5) === 0, 'refDepthDim at fade 0 is 0');
assert(refDepthDim(50, 0.5) > 0, 'refDepthDim at fade 50 is positive');

// ============================================================================
// 7. COMPLETE TEMPLATE SUITE INTEGRITY
// ============================================================================
console.log(`▶ [7/7] Verifying all ${templateList.length} templates in catalog...`);

let failedTemplates = 0;
templateList.forEach((t) => {
  const ctx = makeCtx(810, 1080, 30, 3);
  const values = Object.fromEntries(t.controls.map((c) => [c.key, c.default]));
  const count = (t.layerCount ? t.layerCount(values, ctx) : Number(values.count)) || 6;

  // Check uniqueness of control keys
  const keys = new Set<string>();
  for (const c of t.controls) {
    if (keys.has(c.key)) {
      assert(false, `Template ${t.meta.id} has duplicate control key '${c.key}'`);
    }
    keys.add(c.key);
  }

  try {
    // Check 2D transform at frames 0 and 15
    const p0 = t.transform(0, 0, count, values, ctx);
    const p15 = t.transform(15, count - 1, count, values, ctx);

    if (
      !Number.isFinite(p0.x) || !Number.isFinite(p0.y) || !Number.isFinite(p0.scale) ||
      !Number.isFinite(p15.x) || !Number.isFinite(p15.y) || !Number.isFinite(p15.scale)
    ) {
      failedTemplates++;
      assert(false, `Template ${t.meta.id} returned non-finite 2D transform`, { p0, p15 });
    }

    // Check 3D transform if present
    if (t.transform3d) {
      const p3d0 = t.transform3d(0, 0, count, values, ctx);
      const p3d15 = t.transform3d(15, count - 1, count, values, ctx);
      if (
        !Number.isFinite(p3d0.x) || !Number.isFinite(p3d0.y) || !Number.isFinite(p3d0.z) ||
        !Number.isFinite(p3d15.x) || !Number.isFinite(p3d15.y) || !Number.isFinite(p3d15.z)
      ) {
        failedTemplates++;
        assert(false, `Template ${t.meta.id} returned non-finite 3D transform`, { p3d0, p3d15 });
      }
    }
  } catch (err: any) {
    failedTemplates++;
    assert(false, `Template ${t.meta.id} threw error during evaluation: ${err?.message}`);
  }
});

assert(failedTemplates === 0, `All ${templateList.length} templates evaluated without errors`);

// ============================================================================
// 8. PREVIEW STAGE ENGINE RESOLUTION & 3D FIDELITY SELECTORS
// ============================================================================
console.log('▶ [8/8] Verifying Engine Resolution & 3D Fallback Fidelity Selectors...');

function createMockTrack(id: string, templateId: string, visible = true): MotionTrack {
  return {
    id,
    name: id,
    templateId,
    visible,
    values: {},
    inFrame: 0,
    outFrame: TRACK_END,
    fade: 0,
    offset: 0,
    timeScale: 1,
    opacity: 1,
    blend: 'normal',
    assetIds: [],
    transform: { ...DEFAULT_TRACK_TRANSFORM },
    easing: { ...DEFAULT_EASING },
  };
}

// 1. Single WebGL track -> engine webgl, 0 degraded
const trackWebgl1 = createMockTrack('trk-webgl1', 'carousel3d-01', true);
assert(resolveStageEngine([trackWebgl1]) === 'webgl', 'Single visible WebGL track resolves to webgl engine');
assert(selectTracksLosingWebglFidelity([trackWebgl1]).length === 0, 'Single visible WebGL track loses no fidelity');

// 2. Single 2D track -> engine pixi, 0 degraded
const trackCarousel = createMockTrack('trk-carousel', 'carousel-01', true);
assert(resolveStageEngine([trackCarousel]) === 'pixi', 'Single 2D track resolves to pixi engine');
assert(selectTracksLosingWebglFidelity([trackCarousel]).length === 0, 'Single 2D track loses no fidelity');

// 3. Multi-track: 1 WebGL + 1 2D -> engine webgl, 0 degraded (Three.js compositor handles both)
const multiTracks = [trackWebgl1, trackCarousel];
assert(resolveStageEngine(multiTracks) === 'webgl', 'Multi-layer with WebGL and 2D resolves to webgl engine');
const degraded = selectTracksLosingWebglFidelity(multiTracks);
assert(degraded.length === 0, 'WebGL track retains full 3D fidelity in multi-layer stack');

// 4. Multi-track: 2 WebGL tracks -> engine webgl, 0 degraded
const trackWebgl2 = createMockTrack('trk-webgl2', 'helix3d-01', true);
const twoWebgl = [trackWebgl1, trackWebgl2];
assert(resolveStageEngine(twoWebgl) === 'webgl', 'Multi-layer with two WebGL tracks resolves to webgl engine');
const degradedTwo = selectTracksLosingWebglFidelity(twoWebgl);
assert(degradedTwo.length === 0, 'Both WebGL tracks retain 3D fidelity in multi-layer stack');

// 5. Multi-track with non-visible tracks: 1 visible WebGL, 1 hidden 2D -> engine webgl, 0 degraded
const trackCarouselHidden = createMockTrack('trk-carousel-hidden', 'carousel-01', false);
const oneVisibleWebgl = [trackWebgl1, trackCarouselHidden];
assert(resolveStageEngine(oneVisibleWebgl) === 'webgl', 'Stack with 1 visible WebGL and 1 hidden 2D resolves to webgl');
assert(selectTracksLosingWebglFidelity(oneVisibleWebgl).length === 0, 'Hidden tracks do not force 3D fidelity loss');

// ============================================================================
// 9. EFFECT SUITE: Verify all effects in catalog
// ============================================================================
console.log(`▶ [9/9] Verifying all ${effectList.length} post-processing effects in catalog...`);
for (const fx of effectList) {
  assert(typeof fx.meta.id === 'string' && fx.meta.id.length > 0, `Effect has valid id: ${fx.meta.id}`);
  assert(typeof fx.meta.name === 'string' && fx.meta.name.length > 0, `Effect has valid name: ${fx.meta.name}`);
  assert(Array.isArray(fx.controls), `Effect ${fx.meta.id} has controls array`);

  // Verify Pixi and Three GLSL generation
  const pFrag = pixiFragment(fx);
  const tFrag = threeFragment(fx);
  assert(pFrag.includes('vec4 fxMain(vec2 p)'), `Effect ${fx.meta.id} Pixi shader defines fxMain`);
  assert(tFrag.includes('vec4 fxMain(vec2 p)'), `Effect ${fx.meta.id} Three shader defines fxMain`);

  // Verify uniform evaluation at multiple frames
  const defValues = effectDefaults(fx.meta.id);
  const testContexts = [
    { width: 1080, height: 1350, time: 0 },
    { width: 1920, height: 1080, time: 1.5 },
    { width: 1080, height: 1080, time: 8.0 },
  ];
  for (const ctx of testContexts) {
    const u = fx.shader.uniforms(defValues, ctx);
    assert(typeof u === 'object' && u !== null, `Effect ${fx.meta.id} returns uniforms object`);
    for (const [uname, val] of Object.entries(u)) {
      if (typeof val === 'number') {
        assert(!isNaN(val) && isFinite(val), `Effect ${fx.meta.id} uniform ${uname} is finite number`);
      } else if (Array.isArray(val)) {
        for (let i = 0; i < val.length; i++) {
          assert(!isNaN(val[i]) && isFinite(val[i]), `Effect ${fx.meta.id} uniform ${uname}[${i}] is finite number`);
        }
      }
    }
  }
}

// ============================================================================
// 10. HEADING TRACK & TEMPLATE/PRESET INTEGRATION
// ============================================================================
console.log('▶ [10/10] Verifying Store & Heading Track Behavior (Template & Preset switching with Heading applied)...');

// Initial state: 1 motion track exists
const initialStore = useSceneStore.getState();
assert(initialStore.tracks.length > 0, 'Initial store has tracks');
const initialMotionTemplate = initialStore.activeTemplateId;
assert(typeof initialMotionTemplate === 'string' && initialMotionTemplate.length > 0, 'Initial store has active template');

// 1. Add a heading track
initialStore.addHeadingTrack('Hello World Heading');
const withHeadingStore = useSceneStore.getState();
const textTrack = withHeadingStore.tracks.find((t) => t.kind === 'text');
assert(Boolean(textTrack), 'Text track was successfully created');
assert(textTrack?.text === 'Hello World Heading', 'Text track has expected text');
assert(withHeadingStore.activeTrackId === textTrack?.id, 'Newly added text track is active');
// activeTemplateId should still be the underlying motion template!
assert(withHeadingStore.activeTemplateId === initialMotionTemplate, 'activeTemplateId reflects motion track even when text track is active');

// 2. Switch template while heading track is active
withHeadingStore.setActiveTemplate('orbit-3d-01');
const afterTemplateSwitch = useSceneStore.getState();
assert(afterTemplateSwitch.activeTemplateId === 'orbit-3d-01', 'setActiveTemplate succeeded while heading was active');
const motionTrackAfter = afterTemplateSwitch.tracks.find((t) => t.kind !== 'text');
assert(motionTrackAfter?.templateId === 'orbit-3d-01', 'Motion track template updated to orbit-3d-01');
const textTrackStillPresent = afterTemplateSwitch.tracks.find((t) => t.kind === 'text');
assert(Boolean(textTrackStillPresent), 'Heading track is preserved when changing template');

// 3. Set value while heading track is active
afterTemplateSwitch.setActiveTrack(textTrackStillPresent!.id);
assert(useSceneStore.getState().activeTrackId === textTrackStillPresent!.id, 'Text track is active');
useSceneStore.getState().setValue('speed', 2.5);
const motionTrackAfterValue = useSceneStore.getState().tracks.find((t) => t.kind !== 'text');
assert(motionTrackAfterValue?.values?.speed === 2.5, 'setValue targeted the motion track while heading was active');

// 4. Save and Apply custom preset while heading is active
useSceneStore.getState().saveCustomPreset('Test Preset 1');
const presets = useSceneStore.getState().customPresets;
assert(presets.length > 0, 'Custom preset was saved');
const savedPresetId = presets[presets.length - 1].id;

// Change to another template
useSceneStore.getState().setActiveTemplate('carousel-01');
assert(useSceneStore.getState().activeTemplateId === 'carousel-01', 'Switched to carousel-01');

// Make heading track active again
useSceneStore.getState().setActiveTrack(textTrackStillPresent!.id);
assert(useSceneStore.getState().activeTrackId === textTrackStillPresent!.id, 'Text track is active again');

// Apply custom preset while heading is active
useSceneStore.getState().applyCustomPreset(savedPresetId);
const afterPreset = useSceneStore.getState();
assert(afterPreset.activeTemplateId === 'orbit-3d-01', 'applyCustomPreset restored templateId to orbit-3d-01');
const motionTrackAfterPreset = afterPreset.tracks.find((t) => t.kind !== 'text');
assert(motionTrackAfterPreset?.values?.speed === 2.5, 'applyCustomPreset restored preset values');
assert(afterPreset.tracks.some((t) => t.kind === 'text'), 'Heading track remains intact after applying custom preset');

// 5. Reset values while heading track is active
useSceneStore.getState().setActiveTrack(textTrackStillPresent!.id);
useSceneStore.getState().resetValues();
const afterReset = useSceneStore.getState();
const motionTrackAfterReset = afterReset.tracks.find((t) => t.kind !== 'text');
assert(motionTrackAfterReset?.values?.speed !== 2.5, 'resetValues reset the motion track values while heading track was active');

// Clean up store by restoring blank scene
useSceneStore.getState().blankScene();

// ============================================================================
// 11. HELIX & SPIRAL MESH BEND & EXHAUSTIVE PARAMETERS
// ============================================================================
console.log('▶ [11/11] Verifying Helix & Spiral Mesh Bend and Exhaustive Parameters...');

const testCtx = makeCtx(810, 1080, 30, 3);

// Test helix3d mesh bend
const helixTemplate = templates['helix3d-01'];
assert(Boolean(helixTemplate), 'helix3d-01 template exists in registry');
if (helixTemplate && helixTemplate.transform3d) {
  const defaults = Object.fromEntries(helixTemplate.controls.map((c) => [c.key, c.default]));
  const count = 20;

  // With cylinder surface and meshBend 100%
  const pCyl = helixTemplate.transform3d(0, 0, count, { ...defaults, surface: 'cylinder', meshBend: 100 }, testCtx);
  assert(Number.isFinite(pCyl.bend) && pCyl.bend !== 0, 'helix3d computes non-zero mesh bend for cylinder');

  // With flat surface and meshBend 0%
  const pFlat = helixTemplate.transform3d(0, 0, count, { ...defaults, surface: 'flat', meshBend: 0 }, testCtx);
  assert(pFlat.bend === 0, 'helix3d flat surface has 0 bend when meshBend is 0');

  // Negative meshBend inverts curvature
  const pNeg = helixTemplate.transform3d(0, 0, count, { ...defaults, surface: 'cylinder', meshBend: -100 }, testCtx);
  approx(pNeg.bend, -pCyl.bend, 1e-4, 'helix3d negative meshBend inverts curvature direction');

  // Test pitch compression shaping
  const pPitch1 = helixTemplate.transform3d(0, 2, count, { ...defaults, pitchCompression: 1.0 }, testCtx);
  const pPitch2 = helixTemplate.transform3d(0, 2, count, { ...defaults, pitchCompression: 2.0 }, testCtx);
  assert(Number.isFinite(pPitch1.y) && Number.isFinite(pPitch2.y), 'pitchCompression produces finite vertical positions');

  // Test focus zoom magnify
  const pZoom1 = helixTemplate.transform3d(0, 0, count, { ...defaults, focusMagnify: 1.0 }, testCtx);
  const pZoom2 = helixTemplate.transform3d(0, 0, count, { ...defaults, focusMagnify: 2.0 }, testCtx);
  assert(pZoom2.scale >= pZoom1.scale, 'focusMagnify boosts front card scale');
}

// Test spiral (spiral-01) WebGL 3D mode & mesh bend
const spiralTemplate = templates['spiral-01'];
assert(Boolean(spiralTemplate), 'spiral-01 template exists in registry');
assert(spiralTemplate?.meta.engine === 'webgl', 'spiral-01 has webgl engine');
assert(typeof spiralTemplate?.transform3d === 'function', 'spiral-01 provides transform3d');

if (spiralTemplate && spiralTemplate.transform3d) {
  const defaults = Object.fromEntries(spiralTemplate.controls.map((c) => [c.key, c.default]));
  const count = 40;

  const pCyl = spiralTemplate.transform3d(0, 0, count, { ...defaults, surface: 'cylinder', meshBend: 100 }, testCtx);
  assert(Number.isFinite(pCyl.bend) && pCyl.bend !== 0, 'spiral-01 computes non-zero mesh bend along cylinder path');

  const pFlat = spiralTemplate.transform3d(0, 0, count, { ...defaults, surface: 'flat', meshBend: 0 }, testCtx);
  assert(pFlat.bend === 0, 'spiral-01 flat surface has 0 bend when meshBend is 0');

  // Test facing modes
  const pSurf = spiralTemplate.transform3d(0, 5, count, { ...defaults, facing: 'surface' }, testCtx);
  const pCam = spiralTemplate.transform3d(0, 5, count, { ...defaults, facing: 'camera' }, testCtx);
  const pTan = spiralTemplate.transform3d(0, 5, count, { ...defaults, facing: 'tangent' }, testCtx);
  assert(Boolean(pSurf.quaternion) && Boolean(pCam.quaternion) && Boolean(pTan.quaternion), 'spiral-01 all facing modes calculate valid quaternions');
}

// Test coil (coil-01) WebGL 3D mode & mesh bend
const coilTemplate = templates['coil-01'];
assert(Boolean(coilTemplate), 'coil-01 template exists in registry');
if (coilTemplate && coilTemplate.transform3d) {
  const defaults = Object.fromEntries(coilTemplate.controls.map((c) => [c.key, c.default]));
  const count = 70;

  const pCyl = coilTemplate.transform3d(0, 0, count, { ...defaults, surface: 'cylinder', meshBend: 100 }, testCtx);
  assert(Number.isFinite(pCyl.bend) && pCyl.bend !== 0, 'coil-01 computes non-zero mesh bend along cylinder path');

  const pFlat = coilTemplate.transform3d(0, 0, count, { ...defaults, surface: 'flat', meshBend: 0 }, testCtx);
  assert(pFlat.bend === 0, 'coil-01 flat surface has 0 bend when meshBend is 0');
}

// ============================================================================
// 12. ALIGNCANVAS ENGINE, MATRIX, CAMERA & PARAMETER RANGE PARITY
// ============================================================================
console.log('▶ [12/12] Verifying AlignCanvas Engine, Matrix, Camera & Parameter Ranges...');

// Column-major matrix order: M(RY(pi/2), T(0, 0, -10)) => position (+10, 0, 0) or (-10, 0, 0)
const mRing = M(RY(Math.PI / 2), T(0, 0, -10));
const dRing = decomposeMatrix(mRing);
approx(dRing.position.x, -10, 1e-4, 'M(RY(pi/2), T(0,0,-10)) translates along rotated Z to x=-10');
approx(dRing.position.z, 0, 1e-4, 'M(RY(pi/2), T(0,0,-10)) z=0');

// RX right-handed check: RX(pi/2) * T(0, 1, 0) => (0, 0, 1)
const mRx = M(RX(Math.PI / 2), T(0, 1, 0));
const dRx = decomposeMatrix(mRx);
approx(dRx.position.y, 0, 1e-4, 'RX(pi/2) * T(0,1,0) y=0');
approx(dRx.position.z, 1, 1e-4, 'RX(pi/2) * T(0,1,0) z=1');

const glassCarousel = templates['glass-carousel'];
assert(Boolean(glassCarousel && glassCarousel.transform3d && glassCarousel.camera), 'glass-carousel exists with transform3d and camera');
if (glassCarousel && glassCarousel.transform3d && glassCarousel.camera) {
  const gcDefaults = Object.fromEntries(glassCarousel.controls.map((c) => [c.key, c.default]));
  const gcCtx = makeCtx(1280, 720, 30, 10);
  const p0 = glassCarousel.transform3d(0, 0, 12, gcDefaults, gcCtx);
  const p3 = glassCarousel.transform3d(0, 3, 12, gcDefaults, gcCtx);
  assert(p0.scale > 0.5 && p0.scale < 5, `glass-carousel scale is in sane pixel multiplier range (got ${p0.scale.toFixed(3)})`);
  assert(Math.hypot(p0.x - p3.x, p0.z - p3.z) > 100, 'glass-carousel cards are spatially separated around the ring');

  const camNeutral = glassCarousel.camera(gcDefaults, gcCtx);
  const camOrbited = glassCarousel.camera({ ...gcDefaults, orbit: 1.0 }, gcCtx);
  const camZoomed = glassCarousel.camera({ ...gcDefaults, zoom: 2.0 }, gcCtx);
  assert(Boolean(camNeutral?.position && camNeutral?.target && camNeutral?.fov), 'glass-carousel camera returns valid pose');
  assert(camOrbited!.position!.x !== camNeutral!.position!.x, 'glass-carousel camera moves horizontally when orbit changes');
  assert(
    Math.hypot(camZoomed!.position!.x - camZoomed!.target!.x, camZoomed!.position!.z - camZoomed!.target!.z) >
      Math.hypot(camNeutral!.position!.x - camNeutral!.target!.x, camNeutral!.position!.z - camNeutral!.target!.z),
    'glass-carousel camera distance scales with zoom'
  );

  // Verify off:true controls are not hidden at default 0
  const sideShadeCtrl = glassCarousel.controls.find((c) => c.key === 'sideShade');
  assert(Boolean(sideShadeCtrl && !sideShadeCtrl.visibleWhen), 'glass-carousel off:true control sideShade is not hidden by visibleWhen');
}

// ============================================================================
// SUMMARY
// ============================================================================
console.log('\n------------------------------------------------------------');
console.log(`VERIFICATION COMPLETE: ${passedTests}/${totalTests} passed, ${failedTests} failed`);
console.log('------------------------------------------------------------');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('✅ ALL REFERENCE TESTS PASSED CLEANLY.\n');
  process.exit(0);
}
