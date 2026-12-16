import * as THREE from 'three';

export type ToneMappingId = 'none' | 'linear' | 'reinhard' | 'aces' | 'agx' | 'neutral';

export interface ColorPipelineSettings {
  toneMapping: ToneMappingId;
  exposure: number;
  workingColorSpace: 'srgb' | 'srgb-linear';
}

export const DEFAULT_COLOR_PIPELINE: ColorPipelineSettings = {
  toneMapping: 'aces',
  exposure: 1.0,
  workingColorSpace: 'srgb',
};

export function resolveThreeToneMapping(id: ToneMappingId): THREE.ToneMapping {
  switch (id) {
    case 'none': return THREE.NoToneMapping;
    case 'linear': return THREE.LinearToneMapping;
    case 'reinhard': return THREE.ReinhardToneMapping;
    case 'agx': return THREE.AgXToneMapping;
    case 'neutral': return THREE.NeutralToneMapping;
    case 'aces':
    default:
      return THREE.ACESFilmicToneMapping;
  }
}

export function applyColorPipeline(
  renderer: THREE.WebGLRenderer,
  settings: ColorPipelineSettings,
): void {
  renderer.toneMapping = resolveThreeToneMapping(settings.toneMapping);
  renderer.toneMappingExposure = Math.max(0.1, Math.min(4.0, settings.exposure));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

export interface ParsedCubeLut {
  title: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  data: Float32Array; // length = size^3 * 3
}

/**
 * Parses an Adobe/OCIO `.cube` 3D LUT file into a Float32Array table.
 */
export function parseCubeLut(source: string): ParsedCubeLut {
  let title = 'Untitled LUT';
  let size = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('TITLE')) {
      const m = line.match(/TITLE\s+"?([^"]+)"?/);
      if (m) title = m[1].trim();
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = parseInt(line.split(/\s+/)[1], 10);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) domainMin = [p[0], p[1], p[2]];
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) domainMax = [p[0], p[1], p[2]];
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]);
      const g = Number(parts[1]);
      const b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        values.push(r, g, b);
      }
    }
  }

  if (!Number.isInteger(size) || size < 2 || values.length < size * size * size * 3) {
    throw new Error(`Invalid .cube 3D LUT: expected integer size >= 2 and ${Number.isInteger(size) ? size ** 3 : '?'} entries`);
  }

  return {
    title,
    size,
    domainMin,
    domainMax,
    data: new Float32Array(values.slice(0, size * size * size * 3)),
  };
}

/**
 * Trilinear interpolation of an RGB color [0..1] through a parsed 3D `.cube` LUT.
 */
export function sampleCubeLut(
  lut: ParsedCubeLut,
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  const s = lut.size;
  const maxIdx = s - 1;
  const nr = Math.max(0, Math.min(1, (r - lut.domainMin[0]) / Math.max(1e-6, lut.domainMax[0] - lut.domainMin[0])));
  const ng = Math.max(0, Math.min(1, (g - lut.domainMin[1]) / Math.max(1e-6, lut.domainMax[1] - lut.domainMin[1])));
  const nb = Math.max(0, Math.min(1, (b - lut.domainMin[2]) / Math.max(1e-6, lut.domainMax[2] - lut.domainMin[2])));

  const rf = nr * maxIdx;
  const gf = ng * maxIdx;
  const bf = nb * maxIdx;

  const r0 = Math.floor(rf), r1 = Math.min(maxIdx, r0 + 1), tr = rf - r0;
  const g0 = Math.floor(gf), g1 = Math.min(maxIdx, g0 + 1), tg = gf - g0;
  const b0 = Math.floor(bf), b1 = Math.min(maxIdx, b0 + 1), tb = bf - b0;

  const at = (ri: number, gi: number, bi: number, ch: number) =>
    lut.data[(bi * s * s + gi * s + ri) * 3 + ch];

  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c000 = at(r0, g0, b0, ch);
    const c100 = at(r1, g0, b0, ch);
    const c010 = at(r0, g1, b0, ch);
    const c110 = at(r1, g1, b0, ch);
    const c001 = at(r0, g0, b1, ch);
    const c101 = at(r1, g0, b1, ch);
    const c011 = at(r0, g1, b1, ch);
    const c111 = at(r1, g1, b1, ch);

    const c00 = c000 + (c100 - c000) * tr;
    const c10 = c010 + (c110 - c010) * tr;
    const c01 = c001 + (c101 - c001) * tr;
    const c11 = c011 + (c111 - c011) * tr;

    const c0 = c00 + (c10 - c00) * tg;
    const c1 = c01 + (c11 - c01) * tg;
    out[ch] = c0 + (c1 - c0) * tb;
  }
  return out;
}
