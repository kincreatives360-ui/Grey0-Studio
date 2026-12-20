import type { ControlDef, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';

function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function wrapAngleDiff(target: number, source: number): number {
  let d = (target - source) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const MARTIN_HELIX_CONTROLS: ControlDef[] = [
  { key: 'count', label: 'Card Count', type: 'slider', min: 6, max: 24, step: 1, default: 16, section: 'Layout' },
  { key: 'helixRadius', label: 'Helix Radius', type: 'slider', min: 350, max: 1100, step: 10, default: 620, unit: 'px', section: 'Layout' },
  { key: 'helixTurns', label: 'Helix Turns', type: 'slider', min: 1.0, max: 3.5, step: 0.1, precision: 1, default: 1.8, section: 'Layout' },
  { key: 'helixPitch', label: 'Turn Spacing', type: 'slider', min: 220, max: 720, step: 10, default: 420, unit: 'px', section: 'Layout' },
  { key: 'helixTiltDeg', label: 'Helix Tilt', type: 'slider', min: -25, max: 25, step: 1, default: -6, unit: '°', section: 'Depth' },
  { key: 'orbitTurns', label: 'Orbit Spin', type: 'slider', min: 0.5, max: 3.0, step: 0.1, precision: 1, default: 1.5, unit: '×', section: 'Motion' },
  { key: 'cardScale', label: 'Card Scale', type: 'slider', min: 0.4, max: 1.4, step: 0.05, precision: 2, default: 0.88, unit: '×', section: 'Layout' },
  { key: 'curveBend', label: 'Cylinder Curve', type: 'slider', min: 0, max: 0.45, step: 0.02, precision: 2, default: 0.24, section: 'Depth' },
  { key: 'uncoilStart', label: 'Uncoil Start', type: 'slider', min: 0.35, max: 0.80, step: 0.02, precision: 2, default: 0.60, section: 'Motion' },
  { key: 'gridCols', label: 'Grid Columns', type: 'slider', min: 2, max: 4, step: 1, default: 3, section: 'Layout', advanced: true },
  { key: 'gridRows', label: 'Grid Rows', type: 'slider', min: 1, max: 3, step: 1, default: 2, section: 'Layout', advanced: true },
  { key: 'gridGap', label: 'Grid Gap', type: 'slider', min: 12, max: 120, step: 4, default: 36, unit: 'px', section: 'Layout', advanced: true },
  { key: 'perspective', label: 'Camera Distance', type: 'slider', min: 60, max: 180, step: 5, default: 110, unit: '%', section: 'Depth' },
];

function martinHelixTransform3D(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx
): LayerTransform3D {
  const R = Number(v.helixRadius ?? 620);
  const helixTurns = Number(v.helixTurns ?? 1.8);
  const pitch = Number(v.helixPitch ?? 420);
  const tiltRad = (Number(v.helixTiltDeg ?? -6) * Math.PI) / 180;
  const orbitTurns = Number(v.orbitTurns ?? 1.5);
  const cardScale = Number(v.cardScale ?? 0.88);
  const curveBend = Number(v.curveBend ?? 0.24);
  const uncoilStart = Math.max(0.3, Math.min(0.85, Number(v.uncoilStart ?? 0.60)));
  const settleEnd = Math.min(0.96, uncoilStart + 0.28);

  const gridCols = Math.max(1, Math.round(Number(v.gridCols ?? 3)));
  const gridRows = Math.max(1, Math.round(Number(v.gridRows ?? 2)));
  const gridGap = Number(v.gridGap ?? 36);
  const gridCount = Math.min(count, gridCols * gridRows);

  const t = frame / Math.max(1, ctx.totalFrames);

  // Phase 1: Helix climb & orbit (t = 0 -> uncoilStart)
  const orbitP = Math.min(1, t / Math.max(0.01, uncoilStart));
  const easedOrbit = ctx.ease(orbitP);
  const spinAngle = easedOrbit * Math.PI * 2 * orbitTurns;

  // Ribbon parameter s along the helix (0 = leading card, count-1 = trailing card)
  const s = index / Math.max(1, count - 1);
  // Start ribbon below viewport at t=0 and climb smoothly into center
  const climbY = (1 - easedOrbit) * (pitch * 1.35);
  const theta = (1 - s) * Math.PI * 2 * helixTurns - Math.PI * 0.65 + spinAngle;

  let hx = Math.cos(theta) * R;
  let hz = Math.sin(theta) * R;
  let hy = (s - 0.35) * pitch * helixTurns + climbY;

  // Slight diagonal axis tilt matching reference
  if (tiltRad !== 0) {
    const ct = Math.cos(tiltRad);
    const st = Math.sin(tiltRad);
    const nx = hx * ct - hy * st;
    const ny = hx * st + hy * ct;
    hx = nx;
    hy = ny;
  }

  // Upright outward-facing orientation on the cylinder
  const hRotY = -(theta - Math.PI / 2);
  const hRotZ = tiltRad * 0.45;

  // Phase 2: Uncoil & flatten into 3x2 grid (t = uncoilStart -> settleEnd)
  const uncoilP = t <= uncoilStart ? 0 : t >= settleEnd ? 1 : smoothstep01((t - uncoilStart) / (settleEnd - uncoilStart));

  // Target 3x2 flat grid coordinates (SPRITE_BASE = 340, aspect = 410/287)
  const aspect = 410 / 287;
  const gridScale = Math.min(cardScale * 0.92, 0.85);
  const cellW = 340 * gridScale + gridGap;
  const cellH = (340 / aspect) * gridScale + gridGap;

  const col = index % gridCols;
  const row = Math.floor(index / gridCols);
  const gx = (col - (gridCols - 1) / 2) * cellW;
  const gy = (row - (gridRows - 1) / 2) * cellH + 45;
  const gz = 0;

  if (index < gridCount) {
    const x = hx + (gx - hx) * uncoilP;
    const y = hy + (gy - hy) * uncoilP;
    const z = hz + (gz - hz) * uncoilP;
    const rotationY = hRotY + wrapAngleDiff(0, hRotY) * uncoilP;
    const rotationZ = hRotZ * (1 - uncoilP);
    const scale = cardScale + (gridScale - cardScale) * uncoilP;
    const bend = curveBend * (1 - uncoilP);

    return {
      x,
      y,
      z,
      rotationX: 0,
      rotationY,
      rotationZ,
      scale,
      alpha: 1,
      bend,
      dim: 0,
      shadowStrength: 0,
    };
  }

  // Trailing cards beyond the 3x2 grid glide down and fade cleanly during uncoil
  const fadeOut = 1 - smoothstep01(uncoilP * 1.4);
  return {
    x: hx,
    y: hy + uncoilP * 520,
    z: hz - uncoilP * 300,
    rotationX: 0,
    rotationY: hRotY,
    rotationZ: hRotZ,
    scale: cardScale * (1 - uncoilP * 0.25),
    alpha: fadeOut,
    bend: curveBend * (1 - uncoilP),
    dim: 0,
    shadowStrength: 0,
  };
}

export const martinHelixTemplate: Template = {
  meta: {
    id: 'martin-helix-01',
    name: 'Martin Helix',
    group: 'Carousel & 3D',
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 410 / 287,
    animationMode: 'loop',
    isNew: true,
    motionSignature: 'orbit',
    energy: 'dynamic',
    assetAffinity: 'many',
    preferredAspect: 'landscape',
    typicalDuration: 'medium',
    complexity: 'moderate',
    tags: ['martin', 'helix', 'spiral', 'grid', 'uncoil', 'autoplay', '3d'],
  },
  controls: MARTIN_HELIX_CONTROLS,
  transform: (frame, i, count, v, ctx): LayerTransform => {
    const p = martinHelixTransform3D(frame, i, count, v, ctx);
    const focal = 1600;
    const proj = focal / Math.max(200, focal - p.z);
    return {
      x: p.x * proj,
      y: p.y * proj,
      scale: p.scale * proj,
      rotation: p.rotationZ ?? 0,
      alpha: p.alpha,
      dim: 0,
      depth: p.z,
    };
  },
  transform3d: martinHelixTransform3D,
  camera: (v) => ({
    fov: 48,
    distance: (Number(v.perspective ?? 110) / 100) * 1.35,
    near: 10,
    far: 10000,
  }),
};
