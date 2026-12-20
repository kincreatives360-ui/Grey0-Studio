import assert from 'node:assert/strict';
import {
  applyBehaviorStack,
  createBehaviorInstance,
  searchBehaviors,
  type BehaviorEvalContext,
  type Pose3D,
} from '../src/lib/behaviors';
import {
  buildGraphFromLayer,
  evaluateNodeGraph,
  sortGraphNodes,
  type NodeGraph,
} from '../src/lib/graph';
import {
  buildGrey0ArchiveJson,
  computeProxyDimensions,
  createBatchRenderJobs,
  createStudioLayer,
  deconstructTemplateToShotFrame,
  evaluateLayerTransformAtFrame,
  instantiateMacroAsLayer,
  interpolateMorphPose,
  parseGrey0Archive,
  resolveCompositionFrame,
  resolveCompositionTimeline,
  saveLayerAsMacro,
  shouldGenerateVideoProxy,
} from '../src/lib/studio';
import { sectionFromPathname } from '../src/lib/navSections';
import { buildCustomFragmentShader, type CustomMaterialPreset } from '../src/lib/materials';
import { evaluateLayout, LAYOUT_CATALOG, layoutDefaultsFor } from '../src/lib/layouts';
import { useStudioStore } from '../src/store/useStudioStore';
import {
  deleteProjectStudio,
  isStudioDirty,
  readProjectStudio,
  saveStudio,
  setStudioSaveTarget,
} from '../src/lib/studioPersist';
import { buildSheet } from '../src/lib/paper/sheetBuilder';
import { bakePaperLayout } from '../src/lib/paper/pbdSolver';
import { validateWebSourceSecurity } from '../src/lib/webCompile';
import { resolvePreferredBackend } from '../src/lib/webgpu';
import { extractFFTBands } from '../src/lib/audio/fftAnalyzer';
import { DEFAULT_PARTICLE_CONFIG, evaluateParticleAtTime } from '../src/lib/studio/particleSystem';
import { parseCubeLut, sampleCubeLut } from '../src/lib/color/colorPipeline';
import { LWWMapCRDT } from '../src/lib/collab/crdtSync';

const BASE_POSE: Pose3D = {
  x: 0,
  y: 0,
  z: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  alpha: 1,
  dim: 0,
  bend: 0,
  curl: 0,
};

const CTX: BehaviorEvalContext = {
  timeSec: 1.0,
  durationSec: 6.0,
  frame: 30,
  fps: 30,
  index: 2,
  count: 8,
  width: 1080,
  height: 1350,
};

console.log('🧪 Running Phase 0 Studio Runtime Tests...');

// 1. Behavior catalog search & creation
const motionHits = searchBehaviors('rot', 'motion');
assert.ok(motionHits.some((b) => b.id === 'rotate'), 'searchBehaviors must find rotate');
assert.equal(applyBehaviorStack(BASE_POSE, [], CTX), BASE_POSE, 'empty behavior stack must be identity fast-path');

const rot = createBehaviorInstance('rotate', { speedY: 90, speedX: 0, speedZ: 0, stagger: 0 });
const wave = createBehaviorInstance('wave', { axis: 'y', amplitude: 50, frequency: 0.25, stagger: 0 });
const fade = createBehaviorInstance('depthFade', { startZ: -100, endZ: -500, amount: 80 });
const stacked = applyBehaviorStack({ ...BASE_POSE, z: -300 }, [rot, wave, fade], CTX);
assert.ok(Math.abs(stacked.ry - Math.PI / 2) < 1e-4, 'rotate 90deg/s at 1s must equal pi/2');
assert.ok(Math.abs(stacked.y - 50) < 1e-4, 'wave at 0.25Hz, t=1s must peak at +50');
assert.ok(Math.abs(stacked.dim - 0.4) < 1e-4, 'depthFade halfway between -100 and -500 must dim by 40%');

// Disabled behavior is skipped
const skipped = applyBehaviorStack(BASE_POSE, [{ ...rot, enabled: false }], CTX);
assert.equal(skipped.ry, 0, 'disabled behavior must not modify pose');

// 2. Topological sort & cycle detection
const dag: NodeGraph = {
  id: 'g_dag',
  nodes: [
    { id: 't', type: 'time', x: 0, y: 0, params: {} },
    { id: 'osc', type: 'oscillator', x: 100, y: 0, params: { frequency: 0.25, amplitude: 1 } },
    { id: 'rem', type: 'remap', x: 200, y: 0, params: { inMin: -1, inMax: 1, outMin: 0, outMax: 200 } },
    { id: 'xf', type: 'transform3d', x: 300, y: 0, params: { z: -120 } },
    { id: 'out', type: 'poseOutput', x: 400, y: 0, params: {} },
  ],
  edges: [
    { id: 'e1', fromNodeId: 't', fromPortId: 'seconds', toNodeId: 'osc', toPortId: 'time' },
    { id: 'e2', fromNodeId: 'osc', fromPortId: 'value', toNodeId: 'rem', toPortId: 'value' },
    { id: 'e3', fromNodeId: 'rem', fromPortId: 'value', toNodeId: 'xf', toPortId: 'x' },
    { id: 'e4', fromNodeId: 'xf', fromPortId: 'pose', toNodeId: 'out', toPortId: 'pose' },
  ],
};
const sorted = sortGraphNodes(dag);
assert.equal(sorted.hasCycle, false, 'DAG must have no cycle');
assert.deepEqual(sorted.order, ['t', 'osc', 'rem', 'xf', 'out'], 'DAG topological order must be exact');

const evalRes = evaluateNodeGraph(dag, { ...CTX, basePose: BASE_POSE });
assert.equal(evalRes.hasCycle, false);
assert.ok(Math.abs(evalRes.finalPose.x - 200) < 1e-3, 'oscillator peak 1 remapped to 200 must drive transform3d.x');
assert.equal(evalRes.finalPose.z, -120, 'transform3d param z must apply');

const cyclic: NodeGraph = {
  id: 'g_cyc',
  nodes: [
    { id: 'a', type: 'math', x: 0, y: 0, params: {} },
    { id: 'b', type: 'math', x: 100, y: 0, params: {} },
  ],
  edges: [
    { id: 'e1', fromNodeId: 'a', fromPortId: 'value', toNodeId: 'b', toPortId: 'a' },
    { id: 'e2', fromNodeId: 'b', fromPortId: 'value', toNodeId: 'a', toPortId: 'a' },
  ],
};
const cycSort = sortGraphNodes(cyclic);
assert.equal(cycSort.hasCycle, true, 'cyclic graph must be flagged');
assert.equal(cycSort.cycleNodeIds.length, 2, 'both cyclic nodes must be reported');

// 3. Template deconstruction across real templates
for (const tplId of ['carousel', 'paper-ball-01', 'stickers-01']) {
  const res = deconstructTemplateToShotFrame(tplId);
  assert.equal(res.frame.sourceTemplateId, tplId);
  assert.equal(res.layers.length, 1);
  assert.equal(res.layers[0].kind, 'card-array');
  assert.ok((res.layers[0].cardCount ?? 0) >= 1, `${tplId} must preserve valid cardCount`);
  assert.ok(Object.keys(res.layers[0].templateValues ?? {}).length > 0, `${tplId} must preserve templateValues`);
}

// 4. useStudioStore end-to-end (Shots, Morph, Layers, Behaviors <-> Graph sync, Per-Card Overrides & Detach)
useStudioStore.getState().resetStudio();
const s0 = useStudioStore.getState();
const shot1Id = s0.composition.activeShotId;
const tplLayerId = s0.loadTemplateIntoActiveShot('paper-ball-01');
const mediaLayerId = s0.addLayer('media', 'Hero Cutout', { mediaAssetId: 'asset_hero', transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, opacity: 1 } });
const behId = s0.addBehaviorToLayer(mediaLayerId, 'rotate', { speedY: 60 });
assert.ok(behId, 'addBehaviorToLayer must return instanceId');

s0.updateCardOverride(tplLayerId, 2, { z: 180, scale: 1.25 });
s0.detachCardFromArray(tplLayerId, 2);

const shot2Id = s0.addShot('Shot 2');
const morphId = s0.upsertMorphBridge(shot1Id, shot2Id, { style: 'swirl', durationSec: 0.8 });
assert.ok(morphId, 'upsertMorphBridge must create bridge');

const s1 = useStudioStore.getState();
assert.equal(s1.composition.shots.length, 2);
assert.equal(s1.composition.morphs.length, 1);
assert.equal(s1.composition.morphs[0].style, 'swirl');

const shot1 = s1.composition.shots.find((sh) => sh.id === shot1Id)!;
const tplLayer = shot1.layers.find((l) => l.id === tplLayerId)!;
const mediaLayer = shot1.layers.find((l) => l.id === mediaLayerId)!;
assert.equal(tplLayer.cardOverrides?.[2]?.detached, true, 'card 2 must be detached');
assert.equal(tplLayer.cardOverrides?.[2]?.z, 180, 'card 2 override z must persist');
assert.ok(mediaLayer.graph, 'layer must have synced NodeGraph');

const rebuiltGraph = buildGraphFromLayer(mediaLayer);
const graphEval = evaluateNodeGraph(rebuiltGraph, { ...CTX, basePose: BASE_POSE });
assert.ok(Math.abs(graphEval.finalPose.ry - (60 * Math.PI) / 180) < 1e-4, 'synced layer graph must evaluate rotate behavior identically');

// 5. All 10 procedural layouts produce finite 3D poses
assert.equal(LAYOUT_CATALOG.length, 10, 'must ship 10 procedural layouts');
for (const layout of LAYOUT_CATALOG) {
  const vals = layoutDefaultsFor(layout.id);
  for (let i = 0; i < 8; i++) {
    const pose = evaluateLayout(layout.id, i, 8, vals, {
      width: 1080, height: 1350, timeSec: 1.25, durationSec: 6, cardAspect: 4 / 5,
    });
    assert.ok(Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.z), `${layout.id} must produce finite xyz`);
    assert.ok(Number.isFinite(pose.scale) && pose.scale > 0, `${layout.id} must produce positive scale`);
  }
}

// 6. Expanded behaviors (staggerReveal, velocitySquash, scalePulse) + per-card behaviors
s0.selectShot(shot1Id);
const cardBehId = s0.addBehaviorToCard(tplLayerId, 1, 'scalePulse');
assert.ok(cardBehId, 'addBehaviorToCard must return instanceId');
s0.setLayerLayout(tplLayerId, 'parallax');
const updatedShot = useStudioStore.getState().composition.shots.find((sh) => sh.id === shot1Id)!;
const updatedLayer = updatedShot.layers.find((l) => l.id === tplLayerId)!;
assert.equal(updatedLayer.layoutId, 'parallax', 'setLayerLayout must switch array to parallax');
assert.equal(updatedLayer.templateId, undefined, 'setLayerLayout must clear templateId');
assert.equal(updatedLayer.cardOverrides?.[1]?.behaviors?.length, 1, 'per-card behavior must persist');
s0.resetCardOverride(tplLayerId, 1);
const resetShot = useStudioStore.getState().composition.shots.find((sh) => sh.id === shot1Id)!;
assert.equal(resetShot.layers.find((l) => l.id === tplLayerId)!.cardOverrides?.[1], undefined, 'resetCardOverride must clear override');

// 7. Phase 4: Shot Sequencer, Morph interpolation, and Layer Keyframes
s0.setLayerKeyframe(mediaLayerId, 'x', 0, -200, 'linear');
s0.setLayerKeyframe(mediaLayerId, 'x', 30, 200, 'linear');
const kfShot = useStudioStore.getState().composition.shots.find((sh) => sh.id === shot1Id)!;
const kfMedia = kfShot.layers.find((l) => l.id === mediaLayerId)!;
const midXform = evaluateLayerTransformAtFrame(kfMedia, 15);
assert.ok(Math.abs(midXform.x) < 1e-3, 'linear keyframe midpoint between -200 and +200 must be 0');

const compNow = useStudioStore.getState().composition;
const seqTl = resolveCompositionTimeline(compNow);
assert.equal(seqTl.segments.length, 3, '2 shots + 1 morph bridge must produce 3 sequence segments');
const morphSeg = seqTl.segments[1];
assert.equal(morphSeg.kind, 'morph', 'middle segment must be morph');
const resolvedMid = resolveCompositionFrame(compNow, Math.floor((morphSeg.startFrame + morphSeg.endFrame) / 2));
assert.equal(resolvedMid.kind, 'morph', 'frame inside morph window must resolve to morph');

const morphedPose = interpolateMorphPose(
  { ...BASE_POSE, x: -300, z: 0 },
  { ...BASE_POSE, x: 300, z: -200 },
  0.5,
  0,
  4,
  morphSeg.bridge!,
);
assert.ok(Number.isFinite(morphedPose.x) && Number.isFinite(morphedPose.y) && Number.isFinite(morphedPose.z), 'interpolated morph pose must be finite');

// 8. Phase 5: User Template Macros, Custom Shader Builder, and Graph Node Position Persistence
const macro = saveLayerAsMacro('Hero Float Macro', kfMedia);
assert.equal(macro.name, 'Hero Float Macro', 'macro name must persist');
const macroInst = instantiateMacroAsLayer(macro);
assert.notEqual(macroInst.id, kfMedia.id, 'instantiated macro must get a fresh layer id');
assert.equal(macroInst.kind, kfMedia.kind, 'instantiated macro must preserve layer kind');
const loadedMacroId = s0.loadMacroIntoActiveShot(macro);
assert.ok(loadedMacroId, 'loadMacroIntoActiveShot must return new layer id');

const loadedLayer = useStudioStore.getState().composition.shots
  .find((sh) => sh.id === shot1Id)!.layers
  .find((l) => l.id === loadedMacroId)!;
const firstNodeId = loadedLayer.graph!.nodes[0].id;
s0.moveGraphNode(loadedMacroId, firstNodeId, 145, 210);
const movedNode = useStudioStore.getState().composition.shots
  .find((sh) => sh.id === shot1Id)!.layers
  .find((l) => l.id === loadedMacroId)!.graph!.nodes[0];
assert.equal(movedNode.x, 145, 'moveGraphNode must persist dragged x position');
assert.equal(movedNode.y, 210, 'moveGraphNode must persist dragged y position');

const customPreset: CustomMaterialPreset = {
  id: 'cmat_test',
  name: 'Liquid Chrome',
  tint: '#7dd3fc',
  roughness: 0.15,
  metalness: 0.9,
  iridescence: 0.5,
  clearcoat: 0.8,
  noiseScale: 0.2,
  customGlsl: 'col *= 1.05;',
};
const fragGlsl = buildCustomFragmentShader(customPreset);
assert.ok(fragGlsl.includes('uniform float uRoughness;'), 'custom shader must declare PBR uniforms');
assert.ok(fragGlsl.includes('col *= 1.05;'), 'custom shader must inject custom GLSL snippet');

// 9. Phase 6: .grey0 Archive, Video Proxy, Batch Multi-Aspect Render Queue, Legacy Route Retirement
const archiveJson = buildGrey0ArchiveJson(useStudioStore.getState().composition);
const parsedArchive = parseGrey0Archive(archiveJson);
assert.equal(parsedArchive.format, 'grey0-studio-archive', 'archive format tag must match');
assert.equal(parsedArchive.composition.shots.length, 2, 'archive must preserve all shots');
s0.loadComposition(parsedArchive.composition);
assert.equal(useStudioStore.getState().composition.shots.length, 2, 'loadComposition must hydrate shots');

assert.equal(shouldGenerateVideoProxy({ width: 3840, height: 2160 }), true, '4K video should trigger proxy');
assert.equal(shouldGenerateVideoProxy({ width: 720, height: 1280, fileSizeBytes: 2_000_000 }), true, '>1080p edge triggers proxy');
assert.equal(shouldGenerateVideoProxy({ width: 720, height: 900, fileSizeBytes: 2_000_000 }), false, 'small video skips proxy');
const proxyDims = computeProxyDimensions(3840, 2160);
assert.equal(proxyDims.width, 540, 'proxy max edge must scale to 540px');
assert.equal(proxyDims.height % 2, 0, 'proxy height must be even');

const batchJobs = createBatchRenderJobs('Launch Reel', ['16:9', '9:16', '1:1'], 'webm', 'sequence', 30);
assert.equal(batchJobs.length, 3, 'batch render queue must create 1 job per aspect');
assert.equal(batchJobs[0].width, 1920, '16:9 width must be 1920');
assert.equal(batchJobs[1].height, 1920, '9:16 height must be 1920');
assert.equal(batchJobs[2].width, 1080, '1:1 width must be 1080');

assert.equal(sectionFromPathname('/library'), 'library', '/library route must remain accessible');
assert.equal(sectionFromPathname('/'), 'library', 'default root route must resolve to library (Classic)');

// 10. Custom node preservation in buildGraphFromLayer & cycle evaluation safety
const baseLayer = {
  id: 'layer_custom_test',
  name: 'Custom Graph Layer',
  transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, opacity: 1 },
  behaviors: [createBehaviorInstance('rotate', { speed: 1 })],
};
const initialGraph = buildGraphFromLayer(baseLayer);
const augmentedGraph: NodeGraph = {
  ...initialGraph,
  nodes: [
    ...initialGraph.nodes,
    { id: 'custom_time', type: 'time', label: 'Clock', x: 60, y: 280, enabled: true, params: {} },
    { id: 'custom_osc', type: 'oscillator', label: 'LFO', x: 260, y: 280, enabled: true, params: { frequency: 2, amplitude: 30 } },
  ],
  edges: [
    ...initialGraph.edges,
    { id: 'custom_e1', fromNodeId: 'custom_time', fromPortId: 'time', toNodeId: 'custom_osc', toPortId: 'time' },
    { id: 'custom_e2', fromNodeId: 'custom_osc', fromPortId: 'value', toNodeId: `${baseLayer.id}_xform`, toPortId: 'x' },
  ],
};
const syncedGraph = buildGraphFromLayer(
  { ...baseLayer, behaviors: [] }, // removed behavior should be dropped, custom nodes kept
  augmentedGraph,
);
assert.ok(syncedGraph.nodes.some((n) => n.id === 'custom_time'), 'buildGraphFromLayer must preserve custom time node');
assert.ok(syncedGraph.nodes.some((n) => n.id === 'custom_osc'), 'buildGraphFromLayer must preserve custom oscillator node');
assert.ok(!syncedGraph.nodes.some((n) => n.type === 'behavior'), 'removed behavior backbone node must be dropped');
assert.ok(syncedGraph.edges.some((e) => e.id === 'custom_e1'), 'custom node-to-node edge must be preserved');
assert.ok(syncedGraph.edges.some((e) => e.id === 'custom_e2'), 'custom node-to-backbone signal edge must be preserved');

const cyclicEval = evaluateNodeGraph(
  {
    id: 'g_cycle_eval',
    nodes: [
      { id: 'ca', type: 'remap', x: 0, y: 0, params: {} },
      { id: 'cb', type: 'remap', x: 100, y: 0, params: {} },
    ],
    edges: [
      { id: 'ce1', fromNodeId: 'ca', fromPortId: 'value', toNodeId: 'cb', toPortId: 'value' },
      { id: 'ce2', fromNodeId: 'cb', fromPortId: 'value', toNodeId: 'ca', toPortId: 'value' },
    ],
  },
  { ...CTX, basePose: BASE_POSE },
);
assert.equal(cyclicEval.hasCycle, true, 'evaluateNodeGraph must report hasCycle on feedback loop');
assert.ok(Number.isFinite(cyclicEval.finalPose.x), 'cyclic graph must still return finite base pose');

// 11. Studio per-project persistence round-trip & project-switch isolation
const memStorage = new Map<string, string>();
const prevLS = (globalThis as Record<string, unknown>).localStorage;
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => memStorage.get(k) ?? null,
  setItem: (k: string, v: string) => { memStorage.set(k, String(v)); },
  removeItem: (k: string) => { memStorage.delete(k); },
};
try {
  setStudioSaveTarget('proj_a', null);
  assert.equal(saveStudio(), true, 'saveStudio must persist active composition');
  assert.equal(isStudioDirty(), false, 'isStudioDirty must be false right after save');
  const loadedA = readProjectStudio('proj_a');
  assert.ok(loadedA !== null && loadedA.shots.length === 2, 'readProjectStudio must round-trip shots');
  setStudioSaveTarget('proj_b', null);
  assert.equal(isStudioDirty(), false, 'freshly switched project must start clean until edited');
  s0.addShot('Shot 3');
  assert.equal(isStudioDirty(), true, 'editing composition must mark studio dirty');
  assert.equal(readProjectStudio('proj_b'), null, 'unsaved project B must not receive project A data');
  deleteProjectStudio('proj_a');
  assert.equal(readProjectStudio('proj_a'), null, 'deleteProjectStudio must remove stored entry');
} finally {
  if (prevLS === undefined) delete (globalThis as Record<string, unknown>).localStorage;
  else (globalThis as Record<string, unknown>).localStorage = prevLS;
}

// 12. Paper PBD solver with spatial hash broad-phase
const testSheet = buildSheet(0.8, 60, 6, 1);
const bakedPaper = bakePaperLayout(testSheet, 0.5);
assert.equal(bakedPaper.creased.length, testSheet.vertexCount * 3, 'baked creased mesh must match vertex count');
for (let i = 0; i < bakedPaper.creased.length; i++) {
  assert.ok(Number.isFinite(bakedPaper.creased[i]), 'spatial-hash PBD solver must produce finite coordinates');
}

// 13. Web mode security deny-list
assert.ok(validateWebSourceSecurity('const x = localStorage.getItem("k");') !== null, 'must block localStorage');
assert.ok(validateWebSourceSecurity('fetch("https://evil.example")') !== null, 'must block fetch');
assert.ok(validateWebSourceSecurity('const c = document.cookie;') !== null, 'must block document.cookie');
assert.equal(validateWebSourceSecurity('export default function Card() { return <div className="p-4">Hi</div>; }'), null, 'safe JSX must pass');

// 14. WebGPU probe, Audio FFT + Node Graph, Particles, 3D LUT, CRDT
assert.ok(['webgpu', 'webgl2', 'webgl'].includes(resolvePreferredBackend()), 'backend resolver must return valid backend');

const fakeBins = new Uint8Array(256);
fakeBins[1] = 255; // bass
fakeBins[20] = 128; // mid
const fft = extractFFTBands(fakeBins, 44100);
assert.ok(fft.bass > 0 && fft.mid > 0 && fft.peak === 1, 'extractFFTBands must extract bass/mid/peak');

const fftGraph: NodeGraph = {
  id: 'g_fft',
  nodes: [
    { id: 'fft', type: 'audioFft', x: 0, y: 0, params: { gain: 2 } },
    { id: 'xf', type: 'transform3d', x: 200, y: 0, params: {} },
    { id: 'out', type: 'poseOutput', x: 400, y: 0, params: {} },
  ],
  edges: [
    { id: 'fe1', fromNodeId: 'fft', fromPortId: 'peak', toNodeId: 'xf', toPortId: 'scale' },
    { id: 'fe2', fromNodeId: 'xf', fromPortId: 'pose', toNodeId: 'out', toPortId: 'pose' },
  ],
};
const fftRes = evaluateNodeGraph(fftGraph, { ...CTX, basePose: BASE_POSE, audioFft: fft });
assert.equal(fftRes.finalPose.scale, 2, 'audioFft peak * gain=2 must drive transform3d scale');

const pA = evaluateParticleAtTime(42, 1.5, DEFAULT_PARTICLE_CONFIG);
const pB = evaluateParticleAtTime(42, 1.5, DEFAULT_PARTICLE_CONFIG);
assert.deepEqual(pA, pB, 'particle evaluation must be deterministic for scrubbing/export');
assert.ok(Number.isFinite(pA.x) && Number.isFinite(pA.y) && pA.scale > 0, 'particle sample must be finite');

// Identity 2x2x2 .cube 3D LUT
const identityCube = [
  'TITLE "Identity 2"',
  'LUT_3D_SIZE 2',
  '0 0 0', '1 0 0', '0 1 0', '1 1 0',
  '0 0 1', '1 0 1', '0 1 1', '1 1 1',
].join('\n');
const lut = parseCubeLut(identityCube);
const sampled = sampleCubeLut(lut, 0.25, 0.5, 0.75);
assert.ok(Math.abs(sampled[0] - 0.25) < 1e-5 && Math.abs(sampled[1] - 0.5) < 1e-5 && Math.abs(sampled[2] - 0.75) < 1e-5, '3D .cube LUT trilinear interpolation must match identity');

// LWWMapCRDT commutative merge
const peerA = new LWWMapCRDT('peer_a');
const peerB = new LWWMapCRDT('peer_b');
peerA.set('title', 'Draft A');
peerB.set('title', 'Draft B'); // same clock=1, peer_b > peer_a wins deterministically
peerA.merge(peerB.snapshot());
peerB.merge(peerA.snapshot());
assert.equal(peerA.get('title'), 'Draft B', 'CRDT tie-breaking must converge on peerA');
assert.equal(peerB.get('title'), 'Draft B', 'CRDT tie-breaking must converge on peerB');

import { getAudioFftSnapshot } from '../src/lib/audioFft';

const silentFft = getAudioFftSnapshot(1.2, false);
assert.equal(silentFft.bass, 0, 'audioFft without audio must return 0 bass');
const activeFft = getAudioFftSnapshot(1.2, true);
assert.ok(activeFft.bass > 0 && activeFft.peak <= 1, 'audioFft with audio must return normalized >0 envelope');

const macroLayer = createStudioLayer('media', 'Macro With Graph', {
  graph: {
    id: 'macro_g',
    nodes: [
      { id: 'sig_osc', type: 'oscillator', label: 'Osc', x: 0, y: 0, enabled: true, params: { frequency: 1, amplitude: 50 } },
      { id: 'xf', type: 'transform3d', label: 'Transform', x: 200, y: 0, enabled: true, params: {} },
      { id: 'out', type: 'poseOutput', label: 'Output', x: 400, y: 0, enabled: true, params: {} },
    ],
    edges: [
      { id: 'e_sig', fromNodeId: 'sig_osc', fromPortId: 'value', toNodeId: 'xf', toPortId: 'y' },
      { id: 'e_out', fromNodeId: 'xf', fromPortId: 'pose', toNodeId: 'out', toPortId: 'pose' },
    ],
  },
});
const savedMacro = saveLayerAsMacro('Graph Macro', macroLayer);
const restoredMacroLayer = instantiateMacroAsLayer(savedMacro);
assert.ok(
  restoredMacroLayer.graph?.nodes.some((n) => n.id === 'sig_osc'),
  'macro roundtrip must preserve custom signal graph nodes',
);

console.log('✅ ALL PHASE 0–6 STUDIO RUNTIME TESTS PASSED.');
