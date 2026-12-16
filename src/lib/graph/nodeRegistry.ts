import { clamp } from '@/lib/motion';
import { MOTION_BEHAVIOR_EVALUATORS } from '@/lib/behaviors/motionBehaviors';
import { EXTRA_BEHAVIOR_EVALUATORS } from '@/lib/behaviors/extraBehaviors';
import type { Pose3D } from '@/lib/behaviors/types';
import type { NodeTypeDef } from './types';

const DEG = Math.PI / 180;
const registry = new Map<string, NodeTypeDef>();

export function registerNodeType(def: NodeTypeDef): void {
  registry.set(def.type, def);
}

export function getNodeType(type: string): NodeTypeDef | undefined {
  return registry.get(type);
}

export function listNodeTypes(): NodeTypeDef[] {
  return Array.from(registry.values());
}

// ---- Built-in core node types ----

registerNodeType({
  type: 'time',
  label: 'Time',
  category: 'source',
  inputs: [],
  outputs: [
    { id: 'seconds', label: 'Seconds', type: 'number' },
    { id: 'progress', label: 'Progress (0-1)', type: 'number' },
    { id: 'frame', label: 'Frame', type: 'number' },
  ],
  evaluate: (_in, _p, ctx) => ({
    seconds: ctx.timeSec,
    progress: ctx.durationSec > 0 ? clamp(ctx.timeSec / ctx.durationSec, 0, 1) : 0,
    frame: ctx.frame,
  }),
});

registerNodeType({
  type: 'number',
  label: 'Number',
  category: 'source',
  inputs: [],
  outputs: [{ id: 'value', label: 'Value', type: 'number' }],
  evaluate: (_in, params) => ({ value: Number(params.value ?? 0) }),
});

registerNodeType({
  type: 'oscillator',
  label: 'Oscillator',
  category: 'motion',
  inputs: [{ id: 'time', label: 'Time', type: 'number' }],
  outputs: [{ id: 'value', label: 'Value', type: 'number' }],
  evaluate: (inputs, params, ctx) => {
    const t = inputs.time !== undefined ? Number(inputs.time) : ctx.timeSec;
    const freq = Number(params.frequency ?? 1);
    const amp = Number(params.amplitude ?? 1);
    const phase = Number(params.phase ?? 0);
    const offset = Number(params.offset ?? 0);
    const wave = String(params.waveform ?? 'sine');
    const angle = (t * freq + phase) * Math.PI * 2;
    let raw = Math.sin(angle);
    if (wave === 'cos') raw = Math.cos(angle);
    else if (wave === 'triangle') raw = (2 / Math.PI) * Math.asin(Math.sin(angle));
    return { value: offset + raw * amp };
  },
});

registerNodeType({
  type: 'remap',
  label: 'Remap Range',
  category: 'math',
  inputs: [{ id: 'value', label: 'In', type: 'number', defaultValue: 0 }],
  outputs: [{ id: 'value', label: 'Out', type: 'number' }],
  evaluate: (inputs, params) => {
    const v = Number(inputs.value ?? 0);
    const inMin = Number(params.inMin ?? -1);
    const inMax = Number(params.inMax ?? 1);
    const outMin = Number(params.outMin ?? 0);
    const outMax = Number(params.outMax ?? 100);
    const t = inMax === inMin ? 0 : (v - inMin) / (inMax - inMin);
    const clamped = params.clamp ? clamp(t, 0, 1) : t;
    return { value: outMin + (outMax - outMin) * clamped };
  },
});

registerNodeType({
  type: 'math',
  label: 'Math',
  category: 'math',
  inputs: [
    { id: 'a', label: 'A', type: 'number', defaultValue: 0 },
    { id: 'b', label: 'B', type: 'number', defaultValue: 1 },
  ],
  outputs: [{ id: 'value', label: 'Result', type: 'number' }],
  evaluate: (inputs, params) => {
    const a = Number(inputs.a ?? params.a ?? 0);
    const b = Number(inputs.b ?? params.b ?? 1);
    switch (params.op) {
      case 'sub': return { value: a - b };
      case 'mul': return { value: a * b };
      case 'div': return { value: b === 0 ? 0 : a / b };
      case 'min': return { value: Math.min(a, b) };
      case 'max': return { value: Math.max(a, b) };
      default: return { value: a + b };
    }
  },
});

registerNodeType({
  type: 'transform3d',
  label: 'Transform 3D',
  category: 'geometry',
  inputs: [
    { id: 'pose', label: 'Pose', type: 'pose' },
    { id: 'x', label: 'X', type: 'number' },
    { id: 'y', label: 'Y', type: 'number' },
    { id: 'z', label: 'Z', type: 'number' },
    { id: 'rx', label: 'Rot X', type: 'number' },
    { id: 'ry', label: 'Rot Y', type: 'number' },
    { id: 'rz', label: 'Rot Z', type: 'number' },
    { id: 'scale', label: 'Scale', type: 'number' },
    { id: 'opacity', label: 'Opacity', type: 'number' },
  ],
  outputs: [{ id: 'pose', label: 'Pose', type: 'pose' }],
  evaluate: (inputs, params, ctx) => {
    const base: Pose3D = inputs.pose ?? ctx.basePose;
    return {
      pose: {
        ...base,
        x: base.x + Number(inputs.x ?? params.x ?? 0),
        y: base.y + Number(inputs.y ?? params.y ?? 0),
        z: base.z + Number(inputs.z ?? params.z ?? 0),
        rx: base.rx + Number(inputs.rx ?? params.rx ?? 0) * DEG,
        ry: base.ry + Number(inputs.ry ?? params.ry ?? 0) * DEG,
        rz: base.rz + Number(inputs.rz ?? params.rz ?? 0) * DEG,
        scale: base.scale * Number(inputs.scale ?? params.scale ?? 1),
        alpha: clamp(base.alpha * Number(inputs.opacity ?? params.opacity ?? 1), 0, 1),
      },
    };
  },
});

registerNodeType({
  type: 'behavior',
  label: 'Behavior',
  category: 'motion',
  inputs: [{ id: 'pose', label: 'Pose', type: 'pose' }],
  outputs: [{ id: 'pose', label: 'Pose', type: 'pose' }],
  evaluate: (inputs, params, ctx) => {
    const base: Pose3D = inputs.pose ?? ctx.basePose;
    const behaviorId = String(params.behaviorId ?? '');
    const fn = MOTION_BEHAVIOR_EVALUATORS[behaviorId] ?? EXTRA_BEHAVIOR_EVALUATORS[behaviorId];
    if (!fn) return { pose: base };
    return { pose: fn(base, params.values ?? {}, ctx) };
  },
});

registerNodeType({
  type: 'audioFft',
  label: 'Audio FFT',
  category: 'source',
  inputs: [],
  outputs: [
    { id: 'bass', label: 'Bass', type: 'number' },
    { id: 'mid', label: 'Mid', type: 'number' },
    { id: 'treble', label: 'Treble', type: 'number' },
    { id: 'rms', label: 'RMS', type: 'number' },
    { id: 'peak', label: 'Peak', type: 'number' },
  ],
  evaluate: (_in, params, ctx) => {
    const gain = Number(params.gain ?? 1);
    const fft = ctx.audioFft;
    return {
      bass: (fft?.bass ?? 0) * gain,
      mid: (fft?.mid ?? 0) * gain,
      treble: (fft?.treble ?? 0) * gain,
      rms: (fft?.rms ?? 0) * gain,
      peak: (fft?.peak ?? 0) * gain,
    };
  },
});

registerNodeType({
  type: 'poseOutput',
  label: 'Layer Output',
  category: 'output',
  inputs: [{ id: 'pose', label: 'Pose', type: 'pose' }],
  outputs: [{ id: 'pose', label: 'Pose', type: 'pose' }],
  evaluate: (inputs, _params, ctx) => ({
    pose: inputs.pose ?? ctx.basePose,
  }),
});
