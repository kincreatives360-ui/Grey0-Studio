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
  { key: 'helixRadius', label: 'Helix Radius', type: 'slider', min: 320, max: 900, step: 10, default: 480, unit: 'px', section: 'Layout' },
  { key: 'helixTurns', label: 'Helix Turns', type: 'slider', min: 1.0, max: 3.5, step: 0.1, precision: 1, default: 1.5, section: 'Layout' },
  { key: 'helixPitch', label: 'Turn Spacing', type: 'slider', min: 200, max: 640, step: 10, default: 360, unit: 'px', section: 'Layout' },
  { key: 'helixTiltDeg', label: 'Helix Tilt', type: 'slider', min: -30, max: 30, step: 1, default: -16, unit: '°', section: 'Depth' },
  { key: 'orbitTurns', label: 'Orbit Spin', type: 'slider', min: 0.5, max: 3.0, step: 0.1, precision: 1, default: 1.35, unit: '×', section: 'Motion' },
  { key: 'cardScale', label: 'Card Scale', type: 'slider', min: 0.4, max: 1.4, step: 0.05, precision: 2, default: 0.85, unit: '×', section: 'Layout' },
  { key: 'curveBend', label: 'Cylinder Curve', type: 'slider', min: 0, max: 0.45, step: 0.02, precision: 2, default: 0.28, section: 'Depth' },
  { key: 'uncoilStart', label: 'Uncoil Start', type: 'slider', min: 0.35, max: 0.80, step: 0.02, precision: 2, default: 0.56, section: 'Motion' },
  { key: 'gridCols', label: 'Grid Columns', type: 'slider', min: 2, max: 4, step: 1, default: 3, section: 'Layout', advanced: true },
  { key: 'gridRows', label: 'Grid Rows', type: 'slider', min: 1, max: 3, step: 1, default: 2, section: 'Layout', advanced: true },
  { key: 'gridGap', label: 'Grid Gap', type: 'slider', min: 12, max: 120, step: 4, default: 36, unit: 'px', section: 'Layout', advanced: true },
  { key: 'perspective', label: 'Camera Distance', type: 'slider', min: 60, max: 180, step: 5, default: 100, unit: '%', section: 'Depth' },
];

function martinHelixTransform3D(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx
): LayerTransform3D {
  const R = Number(v.helixRadius ?? 480);
  const helixTurns = Number(v.helixTurns ?? 1.5);
  const pitch = Number(v.helixPitch ?? 360);
  const tiltRad = (Number(v.helixTiltDeg ?? -16) * Math.PI) / 180;
  const orbitTurns = Number(v.orbitTurns ?? 1.35);
  const cardScale = Number(v.cardScale ?? 0.85);
  const curveBend = Number(v.curveBend ?? 0.28);
  const uncoilStart = Math.max(0.3, Math.min(0.85, Number(v.uncoilStart ?? 0.56)));
  const settleEnd = Math.min(0.96, uncoilStart + 0.28);

  const gridCols = Math.max(1, Math.round(Number(v.gridCols ?? 3)));
  const gridRows = Math.max(1, Math.round(Number(v.gridRows ?? 2)));
  const gridGap = Number(v.gridGap ?? 36);
  const gridCount = Math.min(count, gridCols * gridRows);

  const t = frame / Math.max(1, ctx.totalFrames);

  // Phase 1: Helix entry from bottom-left & continuous spiral orbit
  const orbitP = Math.min(1, t / Math.max(0.01, uncoilStart));
  const easedOrbit = ctx.ease(orbitP);
  const spinAngle = easedOrbit * Math.PI * 2 * orbitTurns;

  // Tightly packed ribbon spacing matching ~95% arc coverage per turn
  const s = index / Math.max(1, count - 1);
  // Climb from below viewport at t=0 through center at t=0.35..0.55
  const climbY = (1 - easedOrbit * 1.15) * (pitch * 1.65);
  const theta = (1 - s) * Math.PI * 2 * helixTurns - Math.PI * 0.55 + spinAngle;

  let hx = Math.cos(theta) * R;
  let hz = Math.sin(theta) * R;
  // Upper turns sit higher (negative Y in canvas coords) as s increases
  let hy = (0.45 - s) * pitch * helixTurns + climbY;

  // Diagonal axis tilt sloping upward from bottom-left to top-right
  if (tiltRad !== 0) {
    const ct = Math.cos(tiltRad);
    const st = Math.sin(tiltRad);
    const nx = hx * ct - hy * st;
    const ny = hx * st + hy * ct;
    hx = nx;
    hy = ny;
  }

  // Outward-facing orientation hugging the tilted cylinder
  const hRotY = -(theta - Math.PI / 2);
  const hRotZ = tiltRad * 0.35;

  // Phase 2: Row-by-row uncoil & flatten into 3x2 grid (t = uncoilStart -> settleEnd)
  const row = Math.floor(index / gridCols);
  const rowDelay = index < gridCount ? row * 0.06 : 0;
  const localStart = Math.min(settleEnd - 0.05, uncoilStart + rowDelay);
  const localEnd = Math.min(0.98, settleEnd + rowDelay * 0.5);
  const uncoilP = t <= localStart ? 0 : t >= localEnd ? 1 : smoothstep01((t - localStart) / Math.max(0.01, localEnd - localStart));

  // Target 3x2 flat grid coordinates (BASE = 340, aspect = 410/287)
  const aspect = 410 / 287;
  const gridScale = Math.min(cardScale * 0.88, 0.78);
  const cellW = 340 * aspect * gridScale + gridGap;
  const cellH = 340 * gridScale + gridGap;

  const col = index % gridCols;
  const gx = (col - (gridCols - 1) / 2) * cellW;
  const gy = (row - (gridRows - 1) / 2) * cellH + 30;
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

  // Trailing 10 cards exit along the tilted helix toward top-right and fade out
  const fadeOut = 1 - smoothstep01(uncoilP * 1.35);
  return {
    x: hx + uncoilP * 680,
    y: hy - uncoilP * 580,
    z: hz - uncoilP * 220,
    rotationX: 0,
    rotationY: hRotY,
    rotationZ: hRotZ,
    scale: cardScale * (1 - uncoilP * 0.2),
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
