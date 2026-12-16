import {
  evaluateNumericKeyframes,
  evaluateAngleKeyframes,
  evaluateColorKeyframes,
  evaluateEasing,
  addOrUpdateKeyframe,
  removeKeyframeById,
  moveKeyframeToFrame,
  findKeyframeAtFrame,
  getNearestKeyframeFrames,
  resolveTrackKeyframeState,
  type Keyframe,
} from '../src/lib/keyframeInterpolation';
import type { MotionTrack } from '../src/lib/tracks';
import { evaluateLayerTransformAtFrame } from '../src/lib/studio/studioKeyframes';

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${msg}`);
  } else {
    failed++;
    console.error(`  ❌ ${msg}`);
  }
}

function approx(actual: number, expected: number, epsilon = 1e-3, msg?: string) {
  const diff = Math.abs(actual - expected);
  const ok = diff <= epsilon;
  assert(ok, msg || `Expected ${actual.toFixed(4)} ≈ ${expected.toFixed(4)} (diff ${diff.toExponential(3)} <= ${epsilon})`);
  return ok;
}

console.log('🧪 Running Keyframe Interpolation Tests...\n');

// ============================================================
// 1. evaluateEasing
// ============================================================
console.log('▶ evaluateEasing tests:');

approx(evaluateEasing(0, 'linear'), 0, 1e-5, 'linear(0) = 0');
approx(evaluateEasing(0.5, 'linear'), 0.5, 1e-4, 'linear(0.5) = 0.5');
approx(evaluateEasing(1, 'linear'), 1, 1e-5, 'linear(1) = 1');

approx(evaluateEasing(0, 'easeIn'), 0, 1e-5, 'easeIn(0) = 0');
approx(evaluateEasing(1, 'easeIn'), 1, 1e-5, 'easeIn(1) = 1');
approx(evaluateEasing(0.5, 'easeIn'), 0.125, 1e-3, 'easeIn(0.5) = 0.125');

approx(evaluateEasing(0, 'easeOut'), 0, 1e-5, 'easeOut(0) = 0');
approx(evaluateEasing(1, 'easeOut'), 1, 1e-5, 'easeOut(1) = 1');
approx(evaluateEasing(0.5, 'easeOut'), 0.875, 1e-3, 'easeOut(0.5) = 0.875');

approx(evaluateEasing(0, 'easeInOut'), 0, 1e-5, 'easeInOut(0) = 0');
approx(evaluateEasing(1, 'easeInOut'), 1, 1e-5, 'easeInOut(1) = 1');
approx(evaluateEasing(0.25, 'easeInOut'), 0.0625, 1e-3, 'easeInOut(0.25) = 0.0625');
approx(evaluateEasing(0.5, 'easeInOut'), 0.5, 1e-3, 'easeInOut(0.5) = 0.5');
approx(evaluateEasing(0.75, 'easeInOut'), 0.9375, 1e-3, 'easeInOut(0.75) = 0.9375');

approx(evaluateEasing(0, 'step'), 0, 1e-5, 'step(0) = 0');
approx(evaluateEasing(0.5, 'step'), 0, 1e-5, 'step(0.5) = 0');
approx(evaluateEasing(1, 'step'), 1, 1e-5, 'step(1) = 1');

approx(evaluateEasing(0.5, 'bezier', [0.25, 0.1, 0.25, 1.0]), 0.8024, 1e-2, 'bezier CSS ease at 0.5 ≈ 0.8024');

console.log('');

// ============================================================
// 2. evaluateNumericKeyframes
// ============================================================
console.log('▶ evaluateNumericKeyframes tests:');

const numKfs: Keyframe<number>[] = [
  { id: 'k1', frame: 0, value: 0 },
  { id: 'k2', frame: 10, value: 100 },
  { id: 'k3', frame: 20, value: 200 },
];

approx(evaluateNumericKeyframes(numKfs, -5, 0), 0, 1e-3, 'before first keyframe returns first value');
approx(evaluateNumericKeyframes(numKfs, 25, 0), 200, 1e-3, 'after last keyframe returns last value');
approx(evaluateNumericKeyframes(numKfs, 0, 0), 0, 1e-3, 'at first keyframe returns exact value');
approx(evaluateNumericKeyframes(numKfs, 10, 0), 100, 1e-3, 'at middle keyframe returns exact value');
approx(evaluateNumericKeyframes(numKfs, 5, 0), 50, 1e-3, 'midpoint between 0 and 10 is 50');
approx(evaluateNumericKeyframes(numKfs, 15, 0), 150, 1e-3, 'midpoint between 10 and 20 is 150');

// With easing
const easedKfs: Keyframe<number>[] = [
  { id: 'k1', frame: 0, value: 0, easing: 'easeIn' },
  { id: 'k2', frame: 10, value: 100 },
];
// easeIn: t^3 = 0.5^3 = 0.125, so value = 0 + 100 * 0.125 = 12.5
approx(evaluateNumericKeyframes(easedKfs, 5, 0), 12.5, 1e-3, 'easeIn at midpoint gives 12.5');

console.log('');

// ============================================================
// 3. evaluateAngleKeyframes (shortest path)
// ============================================================
console.log('▶ evaluateAngleKeyframes (shortest path) tests:');

const angleKfs: Keyframe<number>[] = [
  { id: 'k1', frame: 0, value: 350 },
  { id: 'k2', frame: 10, value: 10 },
];

approx(evaluateAngleKeyframes(angleKfs, 0, 0), 350, 1e-3, 'at frame 0 = 350');
approx(evaluateAngleKeyframes(angleKfs, 10, 0), 10, 1e-3, 'at frame 10 = 10');
approx(((evaluateAngleKeyframes(angleKfs, 5, 0) % 360) + 360) % 360, 0, 1e-3, 'midpoint ≡ 0° (shortest path 350->10 is +20)');

// Test crossing 180/-180
const angleKfs2: Keyframe<number>[] = [
  { id: 'k1', frame: 0, value: 170 },
  { id: 'k2', frame: 10, value: -170 },
];
approx(evaluateAngleKeyframes(angleKfs2, 5, 0), 180, 1e-3, 'crossing 180: midpoint = 180 (shortest path)');

console.log('');

// ============================================================
// 4. evaluateColorKeyframes
// ============================================================
console.log('▶ evaluateColorKeyframes tests:');

const colorKfs: Keyframe<string>[] = [
  { id: 'k1', frame: 0, value: '#ff0000' },
  { id: 'k2', frame: 10, value: '#0000ff' },
];

assert(evaluateColorKeyframes(colorKfs, 0, '#000000') === '#ff0000', 'at frame 0 = #ff0000');
assert(evaluateColorKeyframes(colorKfs, 10, '#000000') === '#0000ff', 'at frame 10 = #0000ff');
const midColor = evaluateColorKeyframes(colorKfs, 5, '#000000');
assert(midColor === '#800080', `midpoint = #800080 (got ${midColor})`);

// 3-char hex
const colorKfs3: Keyframe<string>[] = [
  { id: 'k1', frame: 0, value: '#f00' },
  { id: 'k2', frame: 10, value: '#00f' },
];
assert(evaluateColorKeyframes(colorKfs3, 0, '#000') === '#f00', '3-char hex at frame 0');
assert(evaluateColorKeyframes(colorKfs3, 10, '#000') === '#00f', '3-char hex at frame 10');
assert(evaluateColorKeyframes(colorKfs3, 5, '#000') === '#800080', '3-char hex midpoint = #800080');

console.log('');

// ============================================================
// 5. Keyframe helper methods
// ============================================================
console.log('▶ Keyframe helper methods tests:');

let kfs: Keyframe<number>[] = [];
kfs = addOrUpdateKeyframe(kfs, 5, 50);
assert(kfs.length === 1 && kfs[0].frame === 5 && kfs[0].value === 50, 'addOrUpdateKeyframe adds first keyframe');

kfs = addOrUpdateKeyframe(kfs, 5, 75);
assert(kfs.length === 1 && kfs[0].value === 75, 'addOrUpdateKeyframe updates existing frame');

kfs = addOrUpdateKeyframe(kfs, 10, 100);
assert(kfs.length === 2 && kfs[1].frame === 10, 'addOrUpdateKeyframe adds second keyframe');

const removed = removeKeyframeById(kfs, kfs[0].id);
assert(removed.length === 1 && removed[0].frame === 10, 'removeKeyframeById removes correct keyframe');

kfs = addOrUpdateKeyframe([], 0, 0);
kfs = addOrUpdateKeyframe(kfs, 10, 100);
kfs = addOrUpdateKeyframe(kfs, 20, 200);
const moved = moveKeyframeToFrame(kfs, kfs[1].id, 15);
assert(moved.length === 3 && moved[1].frame === 15, 'moveKeyframeToFrame moves keyframe');
assert(moved[0].frame === 0 && moved[2].frame === 20, 'other keyframes unchanged');

const found = findKeyframeAtFrame(kfs, 10);
assert(found !== undefined && found.frame === 10, 'findKeyframeAtFrame finds exact frame');

const nearest = getNearestKeyframeFrames(kfs, 5);
assert(nearest.prev === 0 && nearest.next === 10, 'getNearestKeyframeFrames finds neighbors');

console.log('');

// ============================================================
// 6. resolveTrackKeyframeState
// ============================================================
console.log('▶ resolveTrackKeyframeState tests:');

const mockTrack: MotionTrack = {
  id: 'track1',
  name: 'Test',
  kind: 'media',
  templateId: 'carousel-01',
  values: { speed: 1 },
  easing: { id: 'linear' },
  assetIds: [],
  visible: true,
  opacity: 1,
  blend: 'normal',
  inFrame: 0,
  outFrame: 30,
  offset: 0,
  timeScale: 1,
  fade: 0,
  transform: { x: 10, y: 20, scale: 2, rotation: 45 },
};

const state = resolveTrackKeyframeState(mockTrack, 15, 30);
assert(state.opacity === 1, 'opacity defaults to track.opacity');
assert(state.transform.x === 10, 'transform.x defaults to track.transform.x');
assert(state.transform.y === 20, 'transform.y defaults to track.transform.y');
assert(state.transform.scale === 2, 'transform.scale defaults to track.transform.scale');
assert(state.transform.rotation === 45, 'transform.rotation defaults to track.transform.rotation');
assert(state.values.speed === 1, 'values.speed defaults to track.values.speed');

const animatedTrack: MotionTrack = {
  ...mockTrack,
  keyframes: {
    'transform.x': [
      { id: 'k1', frame: 0, value: 0, easing: 'easeIn' },
      { id: 'k2', frame: 10, value: 100, easing: 'easeIn' },
    ],
    'transform.rotation': [
      { id: 'r1', frame: 0, value: 350, easing: 'linear' },
      { id: 'r2', frame: 10, value: 10, easing: 'linear' },
    ],
  },
};
const animState = resolveTrackKeyframeState(animatedTrack, 5, 30);
approx(animState.transform.x, 12.5, 1e-3, 'resolveTrackKeyframeState respects easeIn on transform.x');
approx(((animState.transform.rotation % 360) + 360) % 360, 0, 1e-3, 'resolveTrackKeyframeState wraps rotation shortest-path');

// ============================================================
// 7. evaluateLayerTransformAtFrame (Studio keyframes)
// ============================================================
console.log('');
console.log('▶ evaluateLayerTransformAtFrame tests:');
const studioLayer = {
  transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, opacity: 1 },
  keyframes: {
    x: [
      { id: 'sx1', frame: 0, value: 0, easing: 'easeIn' as const },
      { id: 'sx2', frame: 10, value: 100, easing: 'easeIn' as const },
    ],
    y: [
      { id: 'sy1', frame: 0, value: 0, easing: 'bezier' as const, bezier: [0.25, 0.1, 0.25, 1.0] as [number, number, number, number] },
      { id: 'sy2', frame: 10, value: 100, easing: 'linear' as const },
    ],
    ry: [
      { id: 'sry1', frame: 0, value: 350, easing: 'linear' as const },
      { id: 'sry2', frame: 10, value: 10, easing: 'linear' as const },
    ],
  },
};
const evalStudio = evaluateLayerTransformAtFrame(studioLayer, 5);
approx(evalStudio.x, 12.5, 1e-3, 'Studio layer x respects easeIn (12.5 at midpoint)');
approx(evalStudio.y, 80.24, 0.5, 'Studio layer y respects cubic bezier easing');
approx(((evalStudio.ry % 360) + 360) % 360, 0, 1e-3, 'Studio layer ry wraps shortest angular path (350° -> 10° = 0°)');

console.log('');

// ============================================================
// Summary
// ============================================================
console.log('------------------------------------------------------------');
console.log(`Results: ${passed}/${passed + failed} passed, ${failed} failed`);
console.log('------------------------------------------------------------');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('✅ ALL KEYFRAME TESTS PASSED.\n');
  process.exit(0);
}