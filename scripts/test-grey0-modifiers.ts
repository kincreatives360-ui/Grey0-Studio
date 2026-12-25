import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry } from 'three';
import { evaluateGrey0Choreography, GREY0_DEFAULT_STYLE } from '../src/engine/generators/choreography/Grey0ChoreographyGenerator';
import { deconstructGrey0Template, generateGrey0StudioFrame } from '../src/engine/generators/studio';
import { applyGrey0AudioBands, extractGrey0FFTBands } from '../src/engine/modifiers/audioDriver';
import { applyGrey0Behaviors } from '../src/engine/modifiers/behaviorDriver';
import { applyGrey0GraphModifier, evaluateGrey0NodeGraph } from '../src/engine/modifiers/graphDriver';
import { applyGrey0Keyframes, evaluateGrey0Easing } from '../src/engine/modifiers/keyframeDriver';
import { bakeGrey0PaperSync, createGrey0PaperGeometry, updateGrey0PaperGeometry } from '../src/engine/modifiers/physicsDriver';
import { applyGrey0ShotModifier, evaluateGrey0ShotSequence } from '../src/engine/modifiers/shotSequencer';

// 1. Shot Sequencer & Keyframes
const sequence = {
  id: 'grey0-seq',
  name: 'Grey0 Sequence',
  fps: 30,
  shots: [
    { id: 'shot-a', name: 'Shot A', durationSec: 2, camera: { x: 0, y: 0, z: 0, distance: 5, fov: 45, mode: 'static', tilt: 0, pan: 0, roll: 0, dofEnabled: false, focusDistance: 5, aperture: 0, bokehShape: 'circle' }, frames: [], layers: [], activeLayerId: null, shared3DWorld: true, lighting: { preset: 'softbox', intensity: 1, angle: 0, reflectiveFloor: false } },
    { id: 'shot-b', name: 'Shot B', durationSec: 2, camera: { x: 2, y: 1, z: 0, distance: 4, fov: 45, mode: 'static', tilt: 0, pan: 0, roll: 0, dofEnabled: false, focusDistance: 5, aperture: 0, bokehShape: 'circle' }, frames: [], layers: [], activeLayerId: null, shared3DWorld: true, lighting: { preset: 'softbox', intensity: 1, angle: 0, reflectiveFloor: false } },
  ],
  morphs: [{ id: 'morph-ab', fromShotId: 'shot-a', toShotId: 'shot-b', durationSec: 1, style: 'smooth' as const, easing: 'cubic' as const }],
} as any;

const shotA = evaluateGrey0ShotSequence(sequence, 0.5);
const morphAB = evaluateGrey0ShotSequence(sequence, 2.5);
assert.equal(shotA.kind, 'shot');
assert.equal(shotA.shotId, 'shot-a');
assert.equal(morphAB.kind, 'morph');
assert.ok(morphAB.progress > 0 && morphAB.progress < 1);
assert.ok(evaluateGrey0Easing(0.5, 'cubicOut' as any) >= 0);

const baseFrame = generateGrey0StudioFrame({
  timeSec: 1,
  width: 1280,
  height: 720,
  layers: [
    { id: 'card-1', kind: 'card', position: [0, 0, 0], size: { width: 1.2, height: 1.6 } },
    { id: 'paper-1', kind: 'deformable-sheet', position: [1.5, 0, 0], size: { width: 1.2, height: 1.6 }, materialParams: { solver: 'paper-pbd', crumple: 0.7 } },
  ],
  postPasses: [
    { id: 'grey0-depth-of-field', enabled: true, order: 0, parameters: { focusDistance: 5, strength: 0.5 } },
    { id: 'grey0-bloom', enabled: true, order: 1, parameters: { amount: 20 } },
  ],
});

applyGrey0ShotModifier(baseFrame, sequence, 2.5, { preset: 'fade-up', duration: 0.8, stagger: 0.05 });
assert.ok(baseFrame.camera.position[0] > 0 && baseFrame.camera.position[0] < 2);

applyGrey0Keyframes(
  baseFrame,
  [
    {
      id: 'k-x',
      target: 'node',
      targetId: 'grey0-card-1',
      property: 'transform.x',
      keyframes: [
        { id: 'k0', frame: 0, value: -1, easing: 'easeInOut' },
        { id: 'k1', frame: 60, value: 1, easing: 'linear' },
      ],
    },
    {
      id: 'k-bloom',
      target: 'postPass',
      targetId: 'grey0-bloom',
      property: 'amount',
      keyframes: [
        { id: 'b0', frame: 0, value: 10 },
        { id: 'b1', frame: 60, value: 90 },
      ],
    },
  ],
  1.0,
  30,
);
assert.equal(baseFrame.nodes[0].transform.position[0], 0);
assert.equal(baseFrame.postPasses?.[1].parameters?.amount, 50);

// 2. Behaviors & Node Graph (with cycle protection)
applyGrey0Behaviors(
  baseFrame,
  [{ nodeId: 'grey0-card-1', behaviors: [{ id: 'beh-1', behaviorId: 'float', enabled: true, values: { amplitude: 0.25, speed: 1 } }] as any }],
  1.0,
);
assert.ok(Number.isFinite(baseFrame.nodes[0].transform.position[1]));

const cyclicGraph = {
  nodes: [
    { id: 'n1', type: 'math', params: { op: 'add', b: 1 } },
    { id: 'n2', type: 'math', params: { op: 'add', b: 1 } },
    { id: 'out', type: 'poseOutput', params: {} },
  ],
  edges: [
    { id: 'e1', fromNodeId: 'n1', fromPortId: 'out', toNodeId: 'n2', toPortId: 'a' },
    { id: 'e2', fromNodeId: 'n2', fromPortId: 'out', toNodeId: 'n1', toPortId: 'a' },
  ],
} as any;
const cycleRes = evaluateGrey0NodeGraph(cyclicGraph, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, scaleX: 1, scaleY: 1, alpha: 1, dim: 0, bend: 0, curl: 0 }, 1, 1280, 720);
assert.equal(cycleRes.hasCycle, true);
applyGrey0GraphModifier(baseFrame, [{ nodeId: 'grey0-card-1', graph: cyclicGraph }], 1.0);
assert.ok(baseFrame.diagnostics.some((d) => d.includes('cycle')));

// 3. Audio FFT
const bins = new Uint8Array(256).fill(180);
const bands = extractGrey0FFTBands(bins, 44100);
assert.ok(bands.bass > 0.5 && bands.rms > 0.5);
const scaleBefore = baseFrame.nodes[0].transform.scale[0];
applyGrey0AudioBands(baseFrame, bands, [
  { band: 'bass', target: 'node', targetId: 'grey0-card-1', property: 'scale', amount: 0.5, base: 1 },
  { band: 'rms', target: 'postPass', targetId: 'grey0-bloom', property: 'amount', amount: 30 },
]);
assert.ok(baseFrame.nodes[0].transform.scale[0] > scaleBefore);
assert.ok(Number(baseFrame.postPasses?.[1].parameters?.amount) > 50);

// 4. Physics (PBD paper determinism)
const bakeA = bakeGrey0PaperSync({ aspect: 0.8, density: 6, sharpness: 0.5, variants: 1 });
const bakeB = bakeGrey0PaperSync({ aspect: 0.8, density: 6, sharpness: 0.5, variants: 1 });
const geomA = createGrey0PaperGeometry(bakeA, 1.2, 1.6);
const geomB = createGrey0PaperGeometry(bakeB, 1.2, 1.6);
updateGrey0PaperGeometry(geomA, bakeA, { seed: 0, crumple: 0.75, creased: true }, 1.2, 1.6);
updateGrey0PaperGeometry(geomB, bakeB, { seed: 0, crumple: 0.75, creased: true }, 1.2, 1.6);
const posA = Array.from((geomA.getAttribute('position') as BufferAttribute).array);
const posB = Array.from((geomB.getAttribute('position') as BufferAttribute).array);
assert.deepEqual(posA, posB);
geomA.dispose();
geomB.dispose();

// 5. Studio template deconstructor + choreography compatibility
const deconstructed = deconstructGrey0Template('grey0-placeholder');
assert.ok(deconstructed.layers.length >= 1);
const choreo = evaluateGrey0Choreography({
  project: {
    templateId: 'grey0-placeholder',
    params: {},
    animation: { duration: 0, alternate: false, movement: 'continuous', direction: 'forward', speed: 1, window: 0.65, tilt: false, easingIntensity: 1, easingCurve: 'default', inOut: false },
    composition: { padding: 0, displacement: 'normal', distribution: { enabled: false, axis: 'horizontal', fill: false, gap: 0.12, columns: 3, symmetry: 1, fade: 0, x: 0, y: 0, z: 0 } },
    media: { seed: 4201 },
    style: GREY0_DEFAULT_STYLE,
  } as any,
  timeSec: 1.5,
  width: 1280,
  height: 720,
});
assert.ok(choreo.nodes.length > 0);

console.log('Milestone 3C modifier & studio unit checks passed.');
