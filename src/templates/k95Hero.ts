import type { ControlDef, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import { buildCenterpieceControls } from './centerpieceControls';

const CENTERPIECE_CONTROLS: ControlDef[] = buildCenterpieceControls({
  centerpiece: 'chrome-rose',
  size: 260,
  thickness: 46,
  spinSpeed: 0.6,
  tiltZ: -11.5,
  wobble: 0,
  tint: '#98a3f8',
});

const GRID_CONTROLS: ControlDef[] = [
  { key: 'gridEnabled', label: 'Cylindrical Grid', type: 'toggle', default: true, section: 'Finish' },
  { key: 'gridColor', label: 'Grid Color', type: 'color', default: '#000000', section: 'Finish', visibleWhen: { key: 'gridEnabled', equals: true } },
  { key: 'gridOpacity', label: 'Grid Opacity', type: 'slider', min: 0, max: 1, step: 0.05, precision: 2, default: 0.35, section: 'Finish', visibleWhen: { key: 'gridEnabled', equals: true } },
  { key: 'gridRadius', label: 'Grid Radius', type: 'slider', min: 1000, max: 5000, step: 50, default: 2800, unit: 'px', section: 'Depth', advanced: true, visibleWhen: { key: 'gridEnabled', equals: true } },
  { key: 'gridSegmentsV', label: 'Grid Columns', type: 'slider', min: 12, max: 96, step: 2, default: 64, section: 'Depth', advanced: true, visibleWhen: { key: 'gridEnabled', equals: true } },
  { key: 'gridSegmentsH', label: 'Grid Rings', type: 'slider', min: 4, max: 32, step: 1, default: 14, section: 'Depth', advanced: true, visibleWhen: { key: 'gridEnabled', equals: true } },
];

function k95Controls(defaultMode: 'rings' | 'spiral' | 'morph'): ControlDef[] {
  return [
    {
      key: 'mode',
      label: 'Formation',
      type: 'pills',
      options: ['rings', 'spiral', 'morph'],
      optionLabels: { rings: 'Rings', spiral: 'Spiral', morph: 'Auto Morph' },
      default: defaultMode,
      section: 'Layout',
    },
    { key: 'count', label: 'Panel Count', type: 'slider', min: 12, max: 84, step: 12, default: 60, section: 'Layout' },
    { key: 'rows', label: 'Ring Rows', type: 'slider', min: 1, max: 7, step: 1, default: 5, section: 'Layout' },
    { key: 'radius', label: 'Ring Radius', type: 'slider', min: 400, max: 2000, step: 20, default: 1080, unit: 'px', section: 'Layout' },
    { key: 'rowSpacing', label: 'Row Spacing', type: 'slider', min: 120, max: 1200, step: 10, default: 540, unit: 'px', section: 'Layout' },
    { key: 'cardScale', label: 'Panel Scale', type: 'slider', min: 0.25, max: 1.4, step: 0.05, precision: 2, default: 0.68, unit: '×', section: 'Layout' },
    { key: 'spinCycles', label: 'Spin Speed', type: 'slider', min: -3, max: 3, step: 0.25, precision: 2, default: 0.5, unit: '×', section: 'Motion' },
    { key: 'counterRotate', label: 'Counter-Rotate Rows', type: 'toggle', default: true, section: 'Motion' },
    { key: 'morphCycles', label: 'Morph Cycles', type: 'slider', min: 0.5, max: 3, step: 0.5, precision: 1, default: 1, unit: '×', section: 'Motion', visibleWhen: { key: 'mode', equals: 'morph' } },
    { key: 'spiralShrink', label: 'Spiral Contraction', type: 'slider', min: 0.4, max: 1.1, step: 0.02, precision: 2, default: 0.72, section: 'Layout', advanced: true },
    { key: 'spiralHeight', label: 'Spiral Height', type: 'slider', min: 400, max: 3200, step: 40, default: 1680, unit: 'px', section: 'Layout', advanced: true },
    { key: 'helixTurns', label: 'Helix Turns', type: 'slider', min: 1, max: 6, step: 0.5, precision: 1, default: 2.5, section: 'Layout', advanced: true },
    { key: 'archBend', label: 'Panel Arch', type: 'slider', min: 0, max: 0.45, step: 0.02, precision: 2, default: 0.18, section: 'Depth' },
    { key: 'waveAmp', label: 'Flag Ripple', type: 'slider', min: 0, max: 0.12, step: 0.005, precision: 3, default: 0.025, section: 'Motion' },
    { key: 'tiltDeg', label: 'Camera Pitch', type: 'slider', min: -30, max: 30, step: 1, default: 0, unit: '°', section: 'Depth' },
    { key: 'perspective', label: 'Camera Distance', type: 'slider', min: 50, max: 200, step: 5, default: 120, unit: '%', section: 'Depth' },
    { key: 'depthDim', label: 'Depth Fog', type: 'slider', min: 0, max: 0.9, step: 0.05, precision: 2, default: 0.35, section: 'Finish' },
    ...CENTERPIECE_CONTROLS,
    ...GRID_CONTROLS,
  ];
}

function wrapAngleDiff(target: number, source: number): number {
  let d = (target - source) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function k95Transform3D(
  frame: number,
  index: number,
  count: number,
  _v: Record<string, any>,
  ctx: TransformCtx
): LayerTransform3D {
  const mode = (_v.mode as string) || 'rings';
  const rows = Math.max(1, Math.round(Number(_v.rows ?? 5)));
  const cols = Math.max(1, Math.ceil(count / rows));
  const row = Math.floor(index / cols);
  const col = index % cols;

  const R = Number(_v.radius ?? 1080);
  const rowSpacing = Number(_v.rowSpacing ?? 540);
  const cardScale = Number(_v.cardScale ?? 0.68);
  const spinCycles = Number(_v.spinCycles ?? 0.5);
  const counterRotate = _v.counterRotate !== false;
  const morphCycles = Number(_v.morphCycles ?? 1);
  const spiralShrink = Number(_v.spiralShrink ?? 0.72);
  const spiralHeight = Number(_v.spiralHeight ?? 1680);
  const helixTurns = Number(_v.helixTurns ?? 2.5);
  const archBend = Number(_v.archBend ?? 0.18);
  const waveAmp = Number(_v.waveAmp ?? 0.025);
  const tiltRad = (Number(_v.tiltDeg ?? 0) * Math.PI) / 180;
  const depthDim = Number(_v.depthDim ?? 0.35);

  const t = frame / Math.max(1, ctx.totalFrames);
  const spinPhase = t * Math.PI * 2 * spinCycles;

  // Rings target
  const dir = counterRotate ? (row % 2 === 0 ? 1 : -1) : 1;
  const baseRingAngle = ((col + (row % 2) * 0.5) / cols) * Math.PI * 2;
  const thetaRing = baseRingAngle + dir * spinPhase;
  const rx = Math.cos(thetaRing) * R;
  const rz = Math.sin(thetaRing) * R;
  const ry = (row - (rows - 1) / 2) * rowSpacing;
  const rotYRing = -(thetaRing - Math.PI / 2);

  // Spiral target
  const rSpiral = R * spiralShrink;
  const thetaSpiral = (index / Math.max(1, count)) * Math.PI * 2 * helixTurns + spinPhase;
  const sx = Math.cos(thetaSpiral) * rSpiral;
  const sz = Math.sin(thetaSpiral) * rSpiral;
  const sy = (index / Math.max(1, count - 1) - 0.5) * spiralHeight;
  const rotYSpiral = -(thetaSpiral - Math.PI / 2);

  let mix = 0;
  if (mode === 'spiral') mix = 1;
  else if (mode === 'morph') {
    mix = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * morphCycles);
  }

  let x = rx + (sx - rx) * mix;
  let y = ry + (sy - ry) * mix;
  let z = rz + (sz - rz) * mix;
  const rotationY = rotYRing + wrapAngleDiff(rotYSpiral, rotYRing) * mix;

  // Apply optional camera pitch tilt around X
  if (tiltRad !== 0) {
    const cy = Math.cos(tiltRad);
    const syTilt = Math.sin(tiltRad);
    const ny = y * cy - z * syTilt;
    const nz = y * syTilt + z * cy;
    y = ny;
    z = nz;
  }

  // Autoplay flag-like idle ripple
  const rippleA = Math.sin(t * Math.PI * 2 * 2 + index * 0.45);
  const rippleB = Math.cos(t * Math.PI * 2 * 1.5 + index * 0.72);
  const rotationX = tiltRad * 0.35 + rippleA * waveAmp;
  const rotationZ = rippleB * waveAmp * 0.8;

  // Subtle depth dim for far-side cards
  const backFrac = Math.max(0, Math.min(1, (-z + R * 0.35) / (R * 1.6)));
  const dim = backFrac * depthDim;

  return {
    x,
    y,
    z,
    rotationX,
    rotationY,
    rotationZ,
    scale: cardScale,
    alpha: 1,
    bend: archBend,
    dim,
  };
}

function makeK95Template(
  id: string,
  name: string,
  tags: string[],
  defaultMode: 'rings' | 'spiral' | 'morph'
): Template {
  return {
    meta: {
      id,
      name,
      group: 'Carousel & 3D',
      engine: 'webgl',
      catalog3d: true,
      repeatAssets: true,
      cardAspect: 0.75,
      animationMode: 'loop',
      isNew: true,
      motionSignature: 'orbit',
      energy: 'dynamic',
      assetAffinity: 'many',
      preferredAspect: 'portrait',
      typicalDuration: 'medium',
      complexity: 'moderate',
      tags,
    },
    controls: k95Controls(defaultMode),
    transform: (frame, i, count, v, ctx): LayerTransform => {
      const p = k95Transform3D(frame, i, count, v, ctx);
      const focal = 1800;
      const proj = focal / Math.max(200, focal - p.z);
      return {
        x: p.x * proj,
        y: p.y * proj,
        scale: p.scale * proj,
        rotation: p.rotationZ ?? 0,
        alpha: p.alpha,
        dim: p.dim,
        depth: p.z,
      };
    },
    transform3d: k95Transform3D,
    camera: (v) => ({
      fov: 50,
      distance: (Number(v.perspective ?? 120) / 100) * 1.45,
      near: 10,
      far: 12000,
    }),
  };
}

export const k95HeroTemplates: Template[] = [
  makeK95Template(
    'k95-rings-01',
    'K95 Rings',
    ['k95', 'rings', '3d', 'chrome', 'rose', 'wireframe', 'autoplay'],
    'rings'
  ),
  makeK95Template(
    'k95-spiral-01',
    'K95 Spiral',
    ['k95', 'spiral', 'helix', '3d', 'chrome', 'rose', 'autoplay'],
    'spiral'
  ),
  makeK95Template(
    'k95-morph-01',
    'K95 Morph',
    ['k95', 'morph', 'rings', 'spiral', '3d', 'chrome', 'autoplay'],
    'morph'
  ),
];
