import { applyGrey0BrandKitToFrame, type Grey0BrandKit } from '../../assets/BrandKit';
import type { Grey0Frame, Grey0Node } from '../../ir/types';

export interface Grey0BentoCellSpec {
  id?: string;
  colSpan: number;
  rowSpan: number;
  kind: 'component' | 'image' | 'video' | 'solid' | 'gradient' | 'text' | 'logo';
  preset?: string;
  src?: string;
  text?: string;
  color?: string;
  materialId?: string;
  materialParams?: Record<string, number | string | boolean | number[]>;
  animate?: boolean;
}

export interface Grey0BentoPreset {
  id: string;
  name: string;
  cols: number;
  cells: Grey0BentoCellSpec[];
}

export interface Grey0BentoRequest {
  presetId: string;
  timeSec: number;
  width: number;
  height: number;
  aspectPreset?: '16:9' | '1:1' | '4:5' | '9:16';
  gap?: number;
  cornerRadius?: number;
  safeMargin?: number;
  brandKit?: Grey0BrandKit;
  customPreset?: Grey0BentoPreset;
}

export interface Grey0BentoPlacedRect {
  index: number;
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const GREY0_BENTO_PRESETS: Grey0BentoPreset[] = [
  {
    id: 'grey0-bento-hero-2',
    name: 'Hero + 2',
    cols: 3,
    cells: [
      { colSpan: 2, rowSpan: 2, kind: 'component', preset: 'grey0-carousel', animate: true },
      { colSpan: 1, rowSpan: 1, kind: 'image', src: '/assets/banks/system-203.jpg', animate: false },
      { colSpan: 1, rowSpan: 1, kind: 'text', text: 'Grey0 Motion', animate: false },
    ],
  },
  {
    id: 'grey0-bento-2x2',
    name: '2x2 Grid',
    cols: 2,
    cells: [
      { colSpan: 1, rowSpan: 1, kind: 'component', preset: 'grey0-carousel', animate: true },
      { colSpan: 1, rowSpan: 1, kind: 'image', src: '/assets/banks/system-210.jpg', animate: false },
      { colSpan: 1, rowSpan: 1, kind: 'image', src: '/assets/banks/system-207.jpg', animate: false },
      { colSpan: 1, rowSpan: 1, kind: 'component', preset: 'grey0-globe', animate: true },
    ],
  },
  {
    id: 'grey0-bento-3-col',
    name: '3-Col',
    cols: 3,
    cells: [
      { colSpan: 1, rowSpan: 2, kind: 'component', preset: 'grey0-elevator', animate: true },
      { colSpan: 1, rowSpan: 2, kind: 'component', preset: 'grey0-hero', animate: true },
      { colSpan: 1, rowSpan: 2, kind: 'image', src: '/assets/banks/system-204.jpg', animate: false },
    ],
  },
  {
    id: 'grey0-bento-split',
    name: 'Split',
    cols: 2,
    cells: [
      { colSpan: 1, rowSpan: 2, kind: 'component', preset: 'grey0-cubic', animate: true },
      { colSpan: 1, rowSpan: 1, kind: 'text', text: 'Designed in Grey0', animate: false },
      { colSpan: 1, rowSpan: 1, kind: 'image', src: '/assets/banks/system-223.jpg', animate: false },
    ],
  },
];

export function findGrey0BentoPreset(id: string): Grey0BentoPreset | undefined {
  return GREY0_BENTO_PRESETS.find((preset) => preset.id === id);
}

export function computeGrey0BentoLayout(
  preset: Grey0BentoPreset,
  worldWidth: number,
  worldHeight: number,
  gap = 0.08,
  safeMargin = 0.12,
): { rows: number; rects: Grey0BentoPlacedRect[] } {
  const cols = Math.max(1, Math.round(preset.cols));
  const occupied: boolean[][] = [];
  const placements: Array<{ index: number; col: number; row: number; colSpan: number; rowSpan: number }> = [];

  const isFree = (r: number, c: number, w: number, h: number) => {
    for (let rr = r; rr < r + h; rr++) {
      for (let cc = c; cc < c + w; cc++) {
        if (occupied[rr]?.[cc]) return false;
      }
    }
    return true;
  };
  const occupy = (r: number, c: number, w: number, h: number) => {
    for (let rr = r; rr < r + h; rr++) {
      occupied[rr] = occupied[rr] ?? [];
      for (let cc = c; cc < c + w; cc++) occupied[rr][cc] = true;
    }
  };

  let maxRow = 1;
  preset.cells.forEach((cell, index) => {
    const colSpan = Math.max(1, Math.min(cols, Math.round(cell.colSpan)));
    const rowSpan = Math.max(1, Math.round(cell.rowSpan));
    let placed = false;
    for (let r = 0; !placed; r++) {
      for (let c = 0; c <= cols - colSpan; c++) {
        if (isFree(r, c, colSpan, rowSpan)) {
          occupy(r, c, colSpan, rowSpan);
          placements.push({ index, col: c, row: r, colSpan, rowSpan });
          maxRow = Math.max(maxRow, r + rowSpan);
          placed = true;
          break;
        }
      }
    }
  });

  const usableW = Math.max(0.4, worldWidth * (1 - safeMargin * 2));
  const usableH = Math.max(0.4, worldHeight * (1 - safeMargin * 2));
  const cellW = Math.max(0.05, (usableW - gap * (cols - 1)) / cols);
  const cellH = Math.max(0.05, (usableH - gap * (maxRow - 1)) / maxRow);

  const rects: Grey0BentoPlacedRect[] = placements.map((p) => {
    const width = p.colSpan * cellW + (p.colSpan - 1) * gap;
    const height = p.rowSpan * cellH + (p.rowSpan - 1) * gap;
    const x = -usableW / 2 + p.col * (cellW + gap) + width / 2;
    const y = usableH / 2 - p.row * (cellH + gap) - height / 2;
    return { ...p, x, y, width, height };
  });

  return { rows: maxRow, rects };
}

export function evaluateGrey0Bento(request: Grey0BentoRequest): Grey0Frame {
  const safeTime = Number.isFinite(request.timeSec) ? request.timeSec : 0;
  const width = Math.max(1, request.width);
  const height = Math.max(1, request.height);
  const aspect = width / height;
  const preset = request.customPreset ?? findGrey0BentoPreset(request.presetId) ?? GREY0_BENTO_PRESETS[0];

  const camZ = 5.5;
  const fovRad = Math.PI / 4;
  const worldHeight = 2 * camZ * Math.tan(fovRad / 2);
  const worldWidth = worldHeight * aspect;
  const gap = request.gap ?? 0.1;
  const safeMargin = request.safeMargin ?? 0.1;
  const cornerRadius = request.cornerRadius ?? 0.08;

  const { rects } = computeGrey0BentoLayout(preset, worldWidth, worldHeight, gap, safeMargin);
  const nodes: Grey0Node[] = [];
  const loopDuration = 6;
  const loopProgress = ((safeTime % loopDuration) + loopDuration) % loopDuration / loopDuration;

  for (const rect of rects) {
    const cell = preset.cells[rect.index];
    const pulse = cell.animate ? 1 + 0.015 * Math.sin(loopProgress * Math.PI * 2 + rect.index) : 1;
    const tileMaterialId = cell.materialId ?? 'grey0-optical-card';
    nodes.push({
      id: cell.id ?? `grey0-bento-tile-${rect.index}`,
      kind: 'card',
      transform: {
        position: [rect.x, rect.y, 0],
        rotation: [0, 0, 0, 1],
        scale: [pulse, pulse, 1],
      },
      material: {
        id: tileMaterialId,
        parameters: {
          radius: Math.min(cornerRadius, Math.min(rect.width, rect.height) * 0.2),
          opacity: 1,
          ...(cell.materialParams ?? {}),
        },
      },
      geometry: {
        width: rect.width,
        height: rect.height,
        depth: 0.03,
        radius: Math.min(cornerRadius, Math.min(rect.width, rect.height) * 0.2),
      },
      assetId: cell.src,
      opacity: 1,
      fallbackFeatures: [],
    });

    if (cell.kind === 'text' && cell.text) {
      nodes.push({
        id: `grey0-bento-text-${rect.index}`,
        kind: 'text',
        transform: {
          position: [rect.x, rect.y, 0.05],
          rotation: [0, 0, 0, 1],
          scale: [Math.min(0.45, rect.width * 0.28), Math.min(0.45, rect.height * 0.28), 1],
        },
        material: {
          id: 'grey0-text',
          parameters: {
            text: cell.text,
            color: cell.color ?? '#ffffff',
            fontSize: 42,
          },
        },
        geometry: { width: rect.width * 0.8, height: rect.height * 0.4, depth: 0, radius: 0 },
        opacity: 1,
        fallbackFeatures: [],
      });
    }
  }

  const frame: Grey0Frame = {
    timeSec: safeTime,
    loopProgress,
    viewport: { width, height, aspect },
    camera: {
      fovRadians: fovRad,
      position: [0, 0, camZ],
      target: [0, 0, 0],
    },
    background: {
      mode: 0,
      colors: [[0.07, 0.08, 0.11], [0.16, 0.2, 0.28], [0.28, 0.34, 0.46], [0.92, 0.94, 0.98]],
      phase: loopProgress,
      cycles: 1,
      scale: 1,
      angleRadians: 0,
      amount: 1,
      transparent: false,
    },
    nodes,
    shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] },
    flare: null,
    postFx: {},
    diagnostics: [],
  };

  if (request.brandKit) {
    applyGrey0BrandKitToFrame(frame, request.brandKit);
  }
  return frame;
}
