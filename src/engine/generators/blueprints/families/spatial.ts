import type { Grey0BlueprintCardPose, Grey0BlueprintEvalContext } from '../types';

const TAU = Math.PI * 2;

function bpNum(ctx: Grey0BlueprintEvalContext, key: string, fallback: number): number {
  const entry = ctx.bp.params?.[key];
  const val = entry?.value ?? entry?.default;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function bpStr(ctx: Grey0BlueprintEvalContext, key: string, fallback: string): string {
  const entry = ctx.bp.params?.[key];
  const val = entry?.value ?? entry?.default;
  return typeof val === 'string' && val ? val : fallback;
}

export function evaluateSpatialBlueprint(type: string, ctx: Grey0BlueprintEvalContext): Grey0BlueprintCardPose[] | null {
  const { count, phase, cardWidth, cardHeight, cornerRadius, radius, direction } = ctx;
  const poses: Grey0BlueprintCardPose[] = [];
  const dir = direction;

  if (type === 'orbital-ring') {
    const r = Math.max(1.3, radius * 0.45);
    const scaleRamp = bpNum(ctx, 'scaleRamp', 0);
    const rampFocus = (bpNum(ctx, 'rampFocus', 0) * Math.PI) / 180;
    const rows = Math.max(1, Math.min(4, Math.round(bpNum(ctx, 'rows', 1))));
    const ringGap = bpNum(ctx, 'ringGap', 0.55);
    for (let row = 0; row < rows; row++) {
      const rowR = r + (row - (rows - 1) / 2) * ringGap;
      const perRow = Math.max(1, Math.ceil(count / rows));
      for (let i = 0; i < perRow; i++) {
        const idx = row * perRow + i;
        if (idx >= count) break;
        const a = (i / perRow + phase * dir * (row % 2 === 1 ? -1 : 1)) * TAU;
        const ramp = scaleRamp > 0 ? 1 + scaleRamp * 0.35 * Math.cos(a - rampFocus) : 1;
        poses.push({
          position: [Math.cos(a) * rowR, Math.sin(a) * rowR, -row * 0.08],
          euler: [0, 0, 0],
          scale: [0.85 * ramp, 0.85 * ramp, 1],
          opacity: 1,
          width: cardWidth,
          height: cardHeight,
          radius: cornerRadius,
        });
      }
    }
    return poses;
  }

  if (type === 'ring' || type === 'carousel-3d') {
    const r = Math.max(1.4, radius * 0.45);
    const scaleRamp = bpNum(ctx, 'scaleRamp', 0);
    const rampFocus = (bpNum(ctx, 'rampFocus', 0) * Math.PI) / 180;
    const rows = Math.max(1, Math.min(4, Math.round(bpNum(ctx, 'rows', 1))));
    const rowGap = bpNum(ctx, 'rowGap', cardHeight * 1.15);
    const perRow = Math.max(1, Math.ceil(count / rows));
    for (let row = 0; row < rows; row++) {
      const yOff = (row - (rows - 1) / 2) * rowGap;
      for (let i = 0; i < perRow; i++) {
        const idx = row * perRow + i;
        if (idx >= count) break;
        const a = (i / perRow + phase * dir * (row % 2 === 1 ? -1 : 1)) * TAU;
        const ramp = scaleRamp > 0 ? 1 + scaleRamp * 0.35 * Math.cos(a - rampFocus) : 1;
        poses.push({
          position: [Math.sin(a) * r, yOff + Math.sin(a * 2) * 0.08, Math.cos(a) * r - r * 0.5],
          euler: [0, a, 0],
          scale: [ramp, ramp, 1],
          opacity: 0.55 + 0.45 * (Math.cos(a) * 0.5 + 0.5),
          width: cardWidth,
          height: cardHeight,
          radius: cornerRadius,
        });
      }
    }
    return poses;
  }

  if (type === 'cubic') {
    const perFace = Math.max(1, Math.round(bpNum(ctx, 'perFace', 1)));
    const grid = Math.max(1, Math.round(Math.sqrt(perFace)));
    const cubeGap = bpNum(ctx, 'cubeGap', 0.08);
    const rubic = bpNum(ctx, 'rubic', 0) !== 0;
    const half = Math.max(0.75, cardWidth * 0.55);
    const cellSize = (half * 2) / grid;
    const spinY = phase * TAU * dir;
    const spinX = Math.sin(phase * TAU) * 0.35;
    const faces: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
      { pos: [0, 0, half], rot: [0, 0, 0] },
      { pos: [0, 0, -half], rot: [0, Math.PI, 0] },
      { pos: [half, 0, 0], rot: [0, Math.PI / 2, 0] },
      { pos: [-half, 0, 0], rot: [0, -Math.PI / 2, 0] },
      { pos: [0, half, 0], rot: [-Math.PI / 2, 0, 0] },
      { pos: [0, -half, 0], rot: [Math.PI / 2, 0, 0] },
    ];
    let idx = 0;
    for (let f = 0; f < 6; f++) {
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const lx = (c - (grid - 1) / 2) * (cellSize + cubeGap);
          const ly = ((grid - 1) / 2 - r) * (cellSize + cubeGap);
          const face = faces[f];
          const sliceTwist = rubic && r === 0 ? Math.sin(phase * TAU) * (Math.PI / 2) : 0;
          poses.push({
            position: [face.pos[0] + (f < 2 ? lx : 0), face.pos[1] + (f < 4 ? ly : 0), face.pos[2]],
            euler: [face.rot[0] + spinX, face.rot[1] + spinY + sliceTwist, face.rot[2]],
            scale: [1 / grid, 1 / grid, 1],
            opacity: 1,
            width: cellSize * 0.94,
            height: cellSize * 0.94,
            radius: cornerRadius,
            img: idx++,
          });
        }
      }
    }
    return poses;
  }

  if (type === 'helix' || type === 'elevator') {
    const r = Math.max(1.2, radius * 0.4);
    for (let i = 0; i < count; i++) {
      const t = (i / count + phase * dir) % 1;
      const a = t * TAU * 1.5;
      poses.push({
        position: [Math.sin(a) * r, (t - 0.5) * 2.8, Math.cos(a) * r - 0.8],
        euler: [0, a, 0],
        scale: [0.85, 0.85, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'globe') {
    const r = Math.max(1.3, radius * 0.45);
    const shape = bpStr(ctx, 'globeShape', 'globe');
    const globeFade = bpNum(ctx, 'globeFade', 0) / 100;
    const globeFace = bpNum(ctx, 'globeFace', 0) !== 0;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      let px = 0;
      let py = 0;
      let pz = 0;
      let ry = 0;
      if (shape === 'ring') {
        const a = (i / count + phase * dir) * TAU;
        const tube = Math.sin((i * 3) * 0.8 + phase * TAU) * 0.35;
        px = Math.cos(a) * (r + tube);
        py = Math.cos((i * 3) * 0.8) * 0.35;
        pz = Math.sin(a) * (r + tube) - 0.6;
        ry = -a;
      } else if (shape === 'triangle' || shape === 'hexagon') {
        const sides = shape === 'triangle' ? 3 : 6;
        const t = ((i / count + phase * dir) % 1 + 1) % 1;
        const seg = t * sides;
        const sIdx = Math.floor(seg);
        const frac = seg - sIdx;
        const a0 = (sIdx / sides) * TAU;
        const a1 = ((sIdx + 1) / sides) * TAU;
        px = (Math.cos(a0) * (1 - frac) + Math.cos(a1) * frac) * r;
        py = (Math.sin(a0) * (1 - frac) + Math.sin(a1) * frac) * r;
        pz = -0.4;
        ry = 0;
      } else {
        const y = 1 - (i / Math.max(1, count - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = golden * i + phase * TAU * dir;
        px = Math.cos(theta) * rad * r;
        py = y * r * 0.8;
        pz = Math.sin(theta) * rad * r - 0.6;
        ry = globeFace ? 0 : -theta;
      }
      const depthNorm = Math.max(0, Math.min(1, (pz + r + 0.6) / (2 * r)));
      poses.push({
        position: [px, py, pz],
        euler: [0, ry, 0],
        scale: [0.72, 0.72, 1],
        opacity: 1 - globeFade * (1 - depthNorm),
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'rotary') {
    const r = Math.max(1.2, radius * 0.42);
    for (let i = 0; i < count; i++) {
      const a = (i / count + phase * dir) * TAU;
      poses.push({
        position: [Math.cos(a) * r, Math.sin(a) * r, 0],
        euler: [0, 0, a - Math.PI / 2],
        scale: [0.8, 0.8, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'spool') {
    const r = Math.max(1.1, radius * 0.38);
    for (let i = 0; i < count; i++) {
      const a = (i / count + phase * dir) * TAU;
      poses.push({
        position: [0, Math.sin(a) * r, Math.cos(a) * r - 0.5],
        euler: [-a, 0, 0],
        scale: [0.9, 0.9, 1],
        opacity: 0.5 + 0.5 * (Math.cos(a) * 0.5 + 0.5),
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'ribbon') {
    for (let i = 0; i < count; i++) {
      const u = i / Math.max(1, count - 1) - 0.5;
      const wave = Math.sin(u * Math.PI * 2 + phase * TAU * dir);
      poses.push({
        position: [u * 3.2, wave * 0.45, Math.cos(u * Math.PI * 2 + phase * TAU) * 0.4],
        euler: [wave * 0.25, u * 0.5, 0],
        scale: [0.82, 0.82, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  return null;
}
