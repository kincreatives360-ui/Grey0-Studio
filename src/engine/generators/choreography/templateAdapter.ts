import type { ControlDef, ControlType, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import { DEFAULT_EASING } from '@/lib/easing';
import { GREY0_CHOREOGRAPHY_TEMPLATES as TEMPLATES, GREY0_CHOREOGRAPHY_CATEGORIES as CATEGORIES } from './templates/registry';
import { controlGroups, defaults as alignDefaults } from './templates/params';
import { flareParams } from './templates/flareParams';
import type { Grey0ControlDefinition as AlignControlDef } from './state/controls';
import type { Grey0Template as AlignTpl, Grey0TemplateEnvironment as Env } from './templates/types';
type CategoryId = AlignTpl['cat'];
import { mat4, clamp01, wrap } from './engine/math';

const CAT_LABELS: Record<CategoryId, string> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, `Align · ${c.label}`])
) as Record<CategoryId, string>;

function convertControl(param: AlignControlDef, sectionOverride?: ControlDef['section']): ControlDef | null {
  if (param.type === 'header') return null;
  const key = param.path.split('.').pop() ?? param.path;
  if (!key) return null;

  let type: ControlType = 'slider';
  let options: string[] | undefined;
  let optionLabels: Record<string, string> | undefined;
  let min: number | undefined;
  let max: number | undefined;
  let step: number | undefined;
  let def: any = param.def;

  if (param.type === 'toggle') {
    type = 'toggle';
    options = ['off', 'on'];
    def = param.def ? 'on' : 'off';
  } else if (param.type === 'segment' || param.type === 'select') {
    type = param.type === 'select' ? 'select' : 'pills';
    options = param.options.map((o) => o.value);
    optionLabels = Object.fromEntries(param.options.map((o) => [o.value, o.label]));
    def = param.def;
  } else if ((param.type as string) === 'color') {
    type = 'color';
    def = (param as any).def;
  } else if ((param.type as string) === 'text') {
    type = 'text';
    def = (param as any).def;
  } else if (param.type === 'range') {
    type = 'slider';
    min = param.min;
    max = param.max;
    step = param.step;
    def = param.def;
  }

  return {
    key,
    label: param.label,
    type,
    min,
    max,
    step,
    options,
    optionLabels,
    default: def,
    section: sectionOverride ?? 'Layout',
    unit: param.type === 'range' && param.unit ? (param.unit as ControlDef['unit']) : '',
    description: param.hint,
    precision: step ? Math.max(0, -Math.floor(Math.log10(step))) : undefined,
  };
}

function buildControlsForAlignTemplate(t: AlignTpl): ControlDef[] {
  const controls: ControlDef[] = [];
  const seen = new Set<string>();

  const push = (c: ControlDef | null, atStart = false) => {
    if (!c || seen.has(c.key)) return;
    seen.add(c.key);
    if (atStart) controls.unshift(c);
    else controls.push(c);
  };

  // Count control
  push({
    key: 'count',
    label: 'Cards',
    type: 'slider',
    min: 1,
    max: t.fixedN ? Math.max(1, t.n) : 100,
    step: 1,
    default: t.n,
    section: 'Layout',
  }, true);

  // Template's own grouped params + speed
  for (const grp of controlGroups(t)) {
    const sec: ControlDef['section'] =
      grp.title === 'Motion' || grp.title === 'Timing'
        ? 'Motion'
        : grp.title === 'Camera' || grp.title === 'Depth' || grp.title === 'Bend'
          ? 'Depth'
          : 'Layout';
    for (const p of grp.controls) {
      push(convertControl(p, sec));
    }
  }

  // Flare params for flare templates
  if (t.kind === 'flare') {
    for (const p of flareParams) {
      push(convertControl(p, 'Motion'));
    }
  } else {
    push({ key: 'dir', label: 'Direction', type: 'pills', options: ['1', '-1'], optionLabels: { '1': 'Forward', '-1': 'Reverse' }, default: '1', section: 'Motion' });
  }

  // Align Motion / Animation & Composition controls
  push({ key: 'animMovement', label: 'Movement', type: 'select', options: ['auto', 'continuous', 'steps', 'cycle', 'random'], default: 'auto', section: 'Motion', advanced: true });
  push({ key: 'animAlternate', label: 'Alternate (Ping-Pong)', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Motion', advanced: true });
  push({ key: 'animWindow', label: 'Phase Spread', type: 'slider', min: 0, max: 1, step: 0.01, default: 0, section: 'Motion', advanced: true });
  push({ key: 'animEasingCurve', label: 'Easing Curve', type: 'select', options: ['default', 'linear', 'inOutSine', 'inOutCubic', 'inOutQuint', 'inOutExpo', 'outBack', 'inOutBack', 'outElastic'], default: 'default', section: 'Motion', advanced: true });
  push({ key: 'animEasingIntensity', label: 'Easing Intensity', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, section: 'Motion', advanced: true });
  push({ key: 'compPadding', label: 'Canvas Padding', type: 'slider', min: 0, max: 0.5, step: 0.01, default: 0, section: 'Layout', advanced: true });
  push({ key: 'distEnabled', label: 'Distribution', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Layout', advanced: true });
  push({ key: 'distAxis', label: 'Distribution Axis', type: 'pills', options: ['vertical', 'horizontal'], default: 'vertical', section: 'Layout', visibleWhen: { key: 'distEnabled', equals: 'on' } });
  push({ key: 'distColumns', label: 'Columns', type: 'slider', min: 1, max: 8, step: 1, default: 3, section: 'Layout', visibleWhen: { key: 'distEnabled', equals: 'on' } });
  push({ key: 'distGap', label: 'Distribution Gap', type: 'slider', min: 0, max: 0.5, step: 0.01, default: 0.08, section: 'Layout', visibleWhen: { key: 'distEnabled', equals: 'on' } });

  // Align Camera controls
  const tStyle = (t.style ?? {}) as Record<string, any>;
  push({ key: 'camFov', label: 'Perspective (FOV)', type: 'slider', min: 10, max: 75, step: 0.5, default: tStyle.camera?.fov ?? 30, section: 'Depth', unit: '°' });
  push({ key: 'camZoom', label: 'Camera Zoom', type: 'slider', min: 0.4, max: 2.5, step: 0.01, default: tStyle.camera?.zoom ?? 1, section: 'Depth', unit: '×' });
  push({ key: 'camOrbit', label: 'Camera Orbit', type: 'slider', min: -1.5, max: 1.5, step: 0.01, default: tStyle.camera?.orbit ?? 0, section: 'Depth' });
  push({ key: 'camTilt', label: 'Camera Tilt', type: 'slider', min: -1, max: 1, step: 0.01, default: tStyle.camera?.tilt ?? 0, section: 'Depth' });
  push({ key: 'camDrift', label: 'Camera Drift', type: 'slider', min: 0, max: 0.6, step: 0.01, default: tStyle.camera?.drift ?? 0, section: 'Depth' });

  // Align Style / Finish controls (Cards, Shadow, Shade, Blur, Glass, Lens, Effects)
  push({ key: 'cardRadius', label: 'Corner Radius', type: 'slider', min: 0, max: 50, step: 0.5, default: (tStyle.card?.radius ?? 0.06) * 100, section: 'Finish', unit: '%' });
  push({ key: 'cardBorder', label: 'Rim Light', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.card?.border ?? 0, section: 'Finish', advanced: true });
  push({ key: 'cardBrightness', label: 'Brightness', type: 'slider', min: 0.3, max: 1.6, step: 0.01, default: tStyle.card?.brightness ?? 1, section: 'Finish', advanced: true });
  push({ key: 'cardOpacity', label: 'Card Opacity', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.card?.opacity ?? 1, section: 'Finish', advanced: true });
  push({ key: 'cardBack', label: 'Back Side', type: 'pills', options: ['mirror', 'solid'], default: tStyle.card?.back ?? 'mirror', section: 'Finish', advanced: true });
  push({ key: 'cardBackColor', label: 'Back Colour', type: 'color', default: tStyle.card?.backColor ?? '#1a1a1d', section: 'Finish', advanced: true });
  push({ key: 'shadowOn', label: 'Shadow', type: 'toggle', options: ['off', 'on'], default: tStyle.shadow?.on ? 'on' : 'off', section: 'Finish', advanced: true });
  push({ key: 'shadowAlpha', label: 'Shadow Opacity', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.shadow?.alpha ?? 0.28, section: 'Finish', visibleWhen: { key: 'shadowOn', equals: 'on' } });
  push({ key: 'shadowSoft', label: 'Shadow Softness', type: 'slider', min: 0.02, max: 0.6, step: 0.01, default: tStyle.shadow?.soft ?? 0.16, section: 'Finish', visibleWhen: { key: 'shadowOn', equals: 'on' } });
  push({ key: 'shadowOffset', label: 'Shadow Offset', type: 'slider', min: 0, max: 0.4, step: 0.005, default: tStyle.shadow?.offset ?? 0.05, section: 'Finish', visibleWhen: { key: 'shadowOn', equals: 'on' } });
  push({ key: 'shadeOn', label: 'Shading', type: 'toggle', options: ['off', 'on'], default: tStyle.shade?.on ? 'on' : 'off', section: 'Finish', advanced: true });
  push({ key: 'shadeAmount', label: 'Shade Amount', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.shade?.amount ?? 0.3, section: 'Finish', visibleWhen: { key: 'shadeOn', equals: 'on' } });
  push({ key: 'shadeGlare', label: 'Glare', type: 'slider', min: 0, max: 2, step: 0.01, default: tStyle.shade?.glare ?? 1, section: 'Finish', visibleWhen: { key: 'shadeOn', equals: 'on' } });
  push({ key: 'shadeSweep', label: 'Glare Sweep', type: 'toggle', options: ['off', 'on'], default: tStyle.shade?.sweep ? 'on' : 'off', section: 'Finish', visibleWhen: { key: 'shadeOn', equals: 'on' } });
  push({ key: 'blurOn', label: 'Depth Blur', type: 'toggle', options: ['off', 'on'], default: tStyle.blur?.on ? 'on' : 'off', section: 'Finish', advanced: true });
  push({ key: 'blurDepth', label: 'Blur Amount', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.blur?.depth ?? 0.25, section: 'Finish', visibleWhen: { key: 'blurOn', equals: 'on' } });
  push({ key: 'blurFocus', label: 'Focus Offset', type: 'slider', min: -3, max: 3, step: 0.01, default: tStyle.blur?.focus ?? 0, section: 'Finish', visibleWhen: { key: 'blurOn', equals: 'on' } });
  push({ key: 'blurEdge', label: 'Edge Blur', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.blur?.edge ?? 0, section: 'Finish', visibleWhen: { key: 'blurOn', equals: 'on' } });
  push({ key: 'glassOn', label: 'Edge Glass', type: 'toggle', options: ['off', 'on'], default: tStyle.glass?.on ? 'on' : 'off', section: 'Finish', advanced: true });
  push({ key: 'glassMode', label: 'Glass Edges', type: 'pills', options: ['all', 'per'], default: tStyle.glass?.mode ?? 'per', section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'glassWidth', label: 'Glass Width', type: 'slider', min: 0.03, max: 0.6, step: 0.01, default: tStyle.glass?.width ?? 0.27, section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'glassRefraction', label: 'Glass Smear', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.glass?.refraction ?? 0.55, section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'glassBulge', label: 'Glass Bulge', type: 'slider', min: 0, max: 2, step: 0.01, default: tStyle.glass?.bulge ?? 0.35, section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'glassDispersion', label: 'Glass Dispersion', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.glass?.dispersion ?? 0.6, section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'glassCurve', label: 'Glass Curve', type: 'pills', options: ['panel', 'lens', 'wave'], default: tStyle.glass?.curve ?? 'panel', section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'glassSoften', label: 'Glass Soften', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.glass?.soften ?? 0.45, section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'glassHighlight', label: 'Glass Haze', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.glass?.highlight ?? 0.3, section: 'Finish', visibleWhen: { key: 'glassOn', equals: 'on' } });
  push({ key: 'cardGlassOn', label: 'Card Glass', type: 'toggle', options: ['off', 'on'], default: tStyle.cardGlass?.on ? 'on' : 'off', section: 'Finish', advanced: true });
  push({ key: 'cardGlassWidth', label: 'Card Glass Width', type: 'slider', min: 0.02, max: 1, step: 0.01, default: tStyle.cardGlass?.width ?? 0.22, section: 'Finish', visibleWhen: { key: 'cardGlassOn', equals: 'on' } });
  push({ key: 'cardGlassRefraction', label: 'Card Glass Refraction', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.cardGlass?.refraction ?? 0.6, section: 'Finish', visibleWhen: { key: 'cardGlassOn', equals: 'on' } });
  push({ key: 'cardGlassDispersion', label: 'Card Glass Dispersion', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.cardGlass?.dispersion ?? 0.5, section: 'Finish', visibleWhen: { key: 'cardGlassOn', equals: 'on' } });
  push({ key: 'lensOn', label: 'Liquid Lens', type: 'toggle', options: ['off', 'on'], default: tStyle.lens?.on ? 'on' : 'off', section: 'Finish', advanced: true });
  push({ key: 'lensMode', label: 'Lens Type', type: 'pills', options: ['glass', 'hole'], default: tStyle.lens?.mode ?? 'glass', section: 'Finish', visibleWhen: { key: 'lensOn', equals: 'on' } });
  push({ key: 'lensShape', label: 'Lens Shape', type: 'pills', options: ['pill', 'circle', 'square'], default: tStyle.lens?.shape ?? 'pill', section: 'Finish', visibleWhen: { key: 'lensOn', equals: 'on' } });
  push({ key: 'lensMotion', label: 'Lens Motion', type: 'pills', options: ['static', 'drift', 'sweep', 'orbit'], default: tStyle.lens?.motion ?? 'static', section: 'Finish', visibleWhen: { key: 'lensOn', equals: 'on' } });
  push({ key: 'lensRefraction', label: 'Lens Refraction', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.lens?.refraction ?? 0.55, section: 'Finish', visibleWhen: { key: 'lensOn', equals: 'on' } });
  push({ key: 'lensDispersion', label: 'Lens Dispersion', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.lens?.dispersion ?? 0.55, section: 'Finish', visibleWhen: { key: 'lensOn', equals: 'on' } });
  push({ key: 'fxGrain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.fx?.grain ?? 0, section: 'Finish', advanced: true });
  push({ key: 'fxVignette', label: 'Vignette', type: 'slider', min: 0, max: 1, step: 0.01, default: tStyle.fx?.vignette ?? 0, section: 'Finish', advanced: true });
  push({ key: 'fxBloom', label: 'Bloom', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.fx?.bloom ?? 0, section: 'Finish', advanced: true });
  push({ key: 'fxChroma', label: 'Chromatic', type: 'slider', min: 0, max: 1.5, step: 0.01, default: tStyle.fx?.chroma ?? 0, section: 'Finish', advanced: true });
  push({ key: 'fxContrast', label: 'Contrast', type: 'slider', min: 0.5, max: 1.6, step: 0.01, default: tStyle.fx?.contrast ?? 1, section: 'Finish', advanced: true });
  push({ key: 'fxSaturation', label: 'Saturation', type: 'slider', min: 0, max: 2, step: 0.01, default: tStyle.fx?.saturation ?? 1, section: 'Finish', advanced: true });
  push({ key: 'fxExposure', label: 'Exposure', type: 'slider', min: 0.4, max: 1.8, step: 0.01, default: tStyle.fx?.exposure ?? 1, section: 'Finish', advanced: true });

  // Apply template's fixed `mods` defaults
  if (t.mods) {
    for (const c of controls) {
      if (c.key in t.mods) {
        c.default = (t.mods as any)[c.key];
      }
    }
  }

  return controls;
}

// Lightweight 2D projection fallback for TemplateThumb thumbnails and verify-reference checks
function buildThumbTransform(t: AlignTpl): Template['transform'] {
  return (frame: number, index: number, count: number, values: Record<string, any>, ctx: TransformCtx): LayerTransform => {
    if (t.kind === 'flare') {
      const p = wrap(frame / Math.max(1, ctx.totalFrames), 1);
      const u = p * Math.max(1, count);
      const active = Math.floor(u) % Math.max(1, count);
      const f = u - Math.floor(u);
      if (index === active) {
        return { x: -f * ctx.width * 0.45, y: 0, scale: 1, rotation: 0, alpha: 1 - f, depth: 2 };
      }
      if (index === (active + 1) % Math.max(1, count)) {
        return { x: (1 - f) * ctx.width * 0.45, y: 0, scale: 1, rotation: 0, alpha: f, depth: 1 };
      }
      return { x: 0, y: 0, scale: 0, rotation: 0, alpha: 0, depth: 0 };
    }

    const p = wrap(frame / Math.max(1, ctx.totalFrames), 1);
    const n = t.fixedN ? t.n : Math.max(1, Math.round(Number(values.count ?? t.n)));
    const asp = ctx.width / Math.max(1, ctx.height);
    const h = t.cardH ?? 0.8;
    const w = h * (t.aspect || 0.8);
    const fov = (t.fov || 30) * (Math.PI / 180);
    const D = 1 / Math.tan(fov / 2);
    const env: Env = {
      p,
      n,
      asp,
      w,
      h,
      D,
      rnd: (i, k) => {
        let x = Math.imul(i * 374761393 + k * 668265263, 1274126177);
        x ^= x >>> 16;
        return (x >>> 0) / 4294967296;
      },
      ez: ctx.ease,
      hold: Number(values.hold ?? t.mods?.hold ?? 0.5),
      vx: asp,
      vy: 1,
      m: n,
      mb: t.step ? 1 : n,
    };

    try {
      const L = t.layout(index, values, env) || {};
      const m = L.m || mat4.model(L.x || 0, L.y || 0, L.z || 0, L.rx || 0, L.ry || 0, L.rz || 0, 1, 1);
      const scale = ctx.height / 2;
      const z = m[14];
      const persp = D / Math.max(0.25, D - z);
      const px = m[12] * persp * scale;
      const py = -m[13] * persp * scale;
      const s = (L.s ?? 1) * persp * (h / 0.8);
      return {
        x: Number.isFinite(px) ? px : 0,
        y: Number.isFinite(py) ? py : 0,
        scale: Number.isFinite(s) ? Math.max(0, s) : 1,
        rotation: Number.isFinite(L.rz) ? -(L.rz ?? 0) : 0,
        alpha: clamp01(L.o ?? 1),
        dim: clamp01(1 - (L.b ?? 1)),
        depth: Number.isFinite(z) ? z * scale + (L.zBias ?? 0) * 10 : 0,
      };
    } catch {
      return { x: 0, y: 0, scale: 1, rotation: 0, alpha: 1, depth: 0 };
    }
  };
}

function normalizeAlignParams(t: AlignTpl, values: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [k, val] of Object.entries(values || {})) {
    if (val === 'on') clean[k] = true;
    else if (val === 'off') clean[k] = false;
    else clean[k] = val;
  }
  return { ...alignDefaults(t), ...clean, ...(t.mods ?? {}) };
}

function buildAlignTransform3D(t: AlignTpl): Template['transform3d'] {
  return (frame: number, index: number, count: number, values: Record<string, any>, ctx: TransformCtx): LayerTransform3D => {
    const scaleWorld = ctx.height * 0.5;
    const P = normalizeAlignParams(t, values);
    if (t.kind === 'flare') {
      const p = wrap(frame / Math.max(1, ctx.totalFrames), 1);
      const u = p * Math.max(1, count);
      const active = Math.floor(u) % Math.max(1, count);
      const f = u - Math.floor(u);
      if (index === active) {
        return { x: -f * ctx.width * 0.45, y: 0, z: 20, rotationX: 0, rotationY: 0, rotationZ: 0, scale: 1, alpha: 1 - f };
      }
      if (index === (active + 1) % Math.max(1, count)) {
        return { x: (1 - f) * ctx.width * 0.45, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scale: 1, alpha: f };
      }
      return { x: 0, y: 0, z: -400, rotationX: 0, rotationY: 0, rotationZ: 0, scale: 0, alpha: 0 };
    }

    const p = wrap(frame / Math.max(1, ctx.totalFrames), 1);
    const n = t.fixedN ? t.n : Math.max(1, Math.round(Number(P.count ?? t.n)));
    const asp = ctx.width / Math.max(1, ctx.height);
    const h = t.cardH ?? 0.8;
    const w = h * (t.aspect || 0.8);
    const fov = (t.fov || 30) * (Math.PI / 180);
    const D = 1 / Math.tan(fov / 2);
    const env: Env = {
      p,
      n,
      asp,
      w,
      h,
      D,
      rnd: (i, k) => {
        let x = Math.imul(i * 374761393 + k * 668265263, 1274126177);
        x ^= x >>> 16;
        return (x >>> 0) / 4294967296;
      },
      ez: ctx.ease,
      hold: Number(P.hold ?? 0.5),
      vx: asp,
      vy: 1,
      m: n,
      mb: t.step ? 1 : n,
    };

    try {
      const L = t.layout(index, P, env) || {};
      const m = L.m || mat4.model(L.x || 0, L.y || 0, L.z || 0, L.rx || 0, L.ry || 0, L.rz || 0, 1, 1);
      const tx = L.x !== undefined ? L.x : m[12];
      const ty = L.y !== undefined ? L.y : m[13];
      const tz = L.z !== undefined ? L.z : m[14];
      const sx = Math.hypot(m[0], m[1], m[2]) || 1;
      const sy = Math.hypot(m[4], m[5], m[6]) || 1;
      const sz = Math.hypot(m[8], m[9], m[10]) || 1;
      const rx = L.rx !== undefined ? L.rx : Math.atan2(m[6] / sy, m[10] / sz);
      const ry = L.ry !== undefined ? L.ry : Math.asin(Math.max(-1, Math.min(1, -m[2] / sx)));
      const rz = L.rz !== undefined ? L.rz : Math.atan2(m[1] / sx, m[0] / sx);
      const baseScale = (L.s ?? 1) * (h / 0.8);
      return {
        x: Number.isFinite(tx) ? tx * scaleWorld : 0,
        y: Number.isFinite(ty) ? -ty * scaleWorld : 0,
        z: Number.isFinite(tz) ? tz * scaleWorld : 0,
        rotationX: Number.isFinite(rx) ? rx : 0,
        rotationY: Number.isFinite(ry) ? ry : 0,
        rotationZ: Number.isFinite(rz) ? -rz : 0,
        scale: Number.isFinite(baseScale) ? Math.max(0, baseScale) : 1,
        scaleX: Number.isFinite(sx) ? sx : 1,
        scaleY: Number.isFinite(sy) ? sy : 1,
        alpha: clamp01(L.o ?? 1),
        dim: clamp01(1 - (L.b ?? 1)),
      };
    } catch {
      return { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scale: 1, alpha: 1 };
    }
  };
}

export function buildAlignTemplates(existingIds: Set<string>): Template[] {
  return TEMPLATES.map((t) => {
    const id = existingIds.has(t.id) ? `align:${t.id}` : t.id;
    return {
      meta: {
        id,
        name: t.name,
        group: CAT_LABELS[t.cat] || `Align · ${t.cat}`,
        defaultEasing: DEFAULT_EASING,
        engine: 'align',
        catalog3d: true,
        cardAspect: t.aspect,
        animationMode: 'loop',
        assetAffinity: 'many',
        preferredAspect: t.aspect > 1 ? 'landscape' : t.aspect < 1 ? 'portrait' : 'square',
        tags: ['align', t.cat, t.kind || '3d'],
      },
      controls: buildControlsForAlignTemplate(t),
      transform: buildThumbTransform(t),
      transform3d: buildAlignTransform3D(t),
      ...(t.fov ? { camera: () => ({ fov: t.fov }) } : {}),
    } satisfies Template;
  });
}
