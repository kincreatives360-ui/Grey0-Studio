import { effectDefaults } from '@/effects';
import type { ActiveEffect } from '@/store/sceneTypes';
import type { Grey0ChoreographyStyle as StyleTree } from './Grey0ChoreographyGenerator';
import type { Grey0Template as AlignTpl } from './templates/types';

export const TPL_FX_PREFIX = 'tpl_fx_';

export const TPL_FX_IDS = {
  bloom: `${TPL_FX_PREFIX}bloom`,
  grain: `${TPL_FX_PREFIX}grain`,
  vignette: `${TPL_FX_PREFIX}vignette`,
  chroma: `${TPL_FX_PREFIX}chroma`,
  glass: `${TPL_FX_PREFIX}glass`,
  cardGlass: `${TPL_FX_PREFIX}card_glass`,
  lens: `${TPL_FX_PREFIX}lens`,
  blur: `${TPL_FX_PREFIX}blur`,
} as const;

export function isTemplateSeededEffect(instanceId: string): boolean {
  return instanceId.startsWith(TPL_FX_PREFIX);
}

/**
 * Extracts active built-in style effects from an Align template so they appear
 * as editable, toggleable, removable entries in the Style -> Effects tab.
 */
export function buildAlignTemplateEffects(tpl: AlignTpl): ActiveEffect[] {
  const out: ActiveEffect[] = [];
  const st = tpl.style as unknown as StyleTree | undefined;
  if (!st) return out;

  if (st.glass?.on) {
    out.push({
      instanceId: TPL_FX_IDS.glass,
      effectId: 'liquid-glass',
      enabled: true,
      values: {
        ...effectDefaults('liquid-glass'),
        area: 'Edges',
        reach: Math.round((st.glass.width ?? 0.27) * 100),
        refraction: Math.round((st.glass.refraction ?? 0.55) * 100),
        dispersion: Math.round((st.glass.dispersion ?? 0.6) * 100),
        glow: Math.round((st.glass.highlight ?? 0.3) * 100),
      },
    });
  }

  if (st.cardGlass?.on) {
    out.push({
      instanceId: TPL_FX_IDS.cardGlass,
      effectId: 'liquid-glass',
      enabled: true,
      values: {
        ...effectDefaults('liquid-glass'),
        area: 'Corners',
        reach: Math.round((st.cardGlass.width ?? 0.22) * 100),
        refraction: Math.round((st.cardGlass.refraction ?? 0.6) * 100),
        dispersion: Math.round((st.cardGlass.dispersion ?? 0.5) * 100),
      },
    });
  }

  if (st.lens?.on) {
    out.push({
      instanceId: TPL_FX_IDS.lens,
      effectId: 'liquid-lens-sweep',
      enabled: true,
      values: {
        ...effectDefaults('liquid-lens-sweep'),
        refraction: st.lens.refraction ?? 0.55,
        frost: st.lens.frost ?? 0,
        dispersion: st.lens.dispersion ?? 0.55,
        bevel: st.lens.bevel ?? 0.05,
        highlight: st.lens.highlight ?? 0.85,
        magnify: st.lens.magnify ?? 0.03,
        shadow: st.lens.shadow ?? 0.55,
        motion: st.lens.motion ?? 'sweep',
        tintA: st.lens.tintA ?? 0.04,
        lensColor: st.lens.tint ?? '#ffffff',
      },
    });
  }

  if (st.blur?.on) {
    out.push({
      instanceId: TPL_FX_IDS.blur,
      effectId: 'dof',
      enabled: true,
      values: {
        ...effectDefaults('dof'),
        amount: Math.round((st.blur.depth ?? 0.25) * 100),
        focusDist: Math.round(((st.blur.focus ?? 0) + 1) * 50),
      },
    });
  }

  if ((st.fx?.bloom ?? 0) > 0) {
    out.push({
      instanceId: TPL_FX_IDS.bloom,
      effectId: 'bloom',
      enabled: true,
      values: {
        ...effectDefaults('bloom'),
        intensity: Math.round((st.fx.bloom ?? 0) * 100),
      },
    });
  }

  if ((st.fx?.grain ?? 0) > 0) {
    out.push({
      instanceId: TPL_FX_IDS.grain,
      effectId: 'grain',
      enabled: true,
      values: {
        ...effectDefaults('grain'),
        amount: Math.round((st.fx.grain ?? 0) * 100),
      },
    });
  }

  if ((st.fx?.vignette ?? 0) > 0) {
    out.push({
      instanceId: TPL_FX_IDS.vignette,
      effectId: 'vignette',
      enabled: true,
      values: {
        ...effectDefaults('vignette'),
        amount: Math.round((st.fx.vignette ?? 0) * 100),
      },
    });
  }

  if ((st.fx?.chroma ?? 0) > 0) {
    out.push({
      instanceId: TPL_FX_IDS.chroma,
      effectId: 'rgb-split',
      enabled: true,
      values: {
        ...effectDefaults('rgb-split'),
        mode: 'radial',
        offset: Math.round((st.fx.chroma ?? 0) * 120) / 10,
      },
    });
  }

  return out;
}

export function mergeAlignTemplateEffects(prevEffects: ActiveEffect[], tpl: AlignTpl | null): ActiveEffect[] {
  const userEffects = prevEffects.filter((e) => !isTemplateSeededEffect(e.instanceId));
  if (!tpl) return userEffects;
  return [...buildAlignTemplateEffects(tpl), ...userEffects];
}

/**
 * Maps a removed/toggled Effects-tab instance ID back to the corresponding
 * Align track parameter patch so removing an effect in Style -> Effects
 * cleanly disables it on the template too.
 */
export function trackPatchForEffectToggle(
  instanceId: string,
  enabled: boolean,
): Record<string, any> | null {
  switch (instanceId) {
    case TPL_FX_IDS.glass:
      return { glassOn: enabled ? 'on' : 'off' };
    case TPL_FX_IDS.cardGlass:
      return { cardGlassOn: enabled ? 'on' : 'off' };
    case TPL_FX_IDS.lens:
      return { lensOn: enabled ? 'on' : 'off' };
    case TPL_FX_IDS.blur:
      return { blurOn: enabled ? 'on' : 'off' };
    case TPL_FX_IDS.bloom:
      return enabled ? { fxBloom: 28 } : { fxBloom: 0 };
    case TPL_FX_IDS.grain:
      return enabled ? { fxGrain: 15 } : { fxGrain: 0 };
    case TPL_FX_IDS.vignette:
      return enabled ? { fxVignette: 32 } : { fxVignette: 0 };
    case TPL_FX_IDS.chroma:
      return enabled ? { fxChroma: 18 } : { fxChroma: 0 };
    default:
      return null;
  }
}

/**
 * Keeps `useSceneStore.effects` in sync when Align style keys (`glassOn`,
 * `lensOn`, `cardGlassOn`, `fxBloom`, etc.) are changed via Look Presets or sliders.
 */
export function syncAlignValueToEffects(
  prevEffects: ActiveEffect[],
  key: string,
  val: any,
): ActiveEffect[] | null {
  const upsert = (
    instanceId: string,
    effectId: string,
    on: boolean,
    patch: Record<string, any>,
  ): ActiveEffect[] => {
    const existing = prevEffects.find((e) => e.instanceId === instanceId);
    if (!on) {
      return existing ? prevEffects.filter((e) => e.instanceId !== instanceId) : prevEffects;
    }
    if (existing) {
      return prevEffects.map((e) =>
        e.instanceId === instanceId
          ? { ...e, enabled: true, values: { ...e.values, ...patch } }
          : e,
      );
    }
    return [
      { instanceId, effectId, enabled: true, values: { ...effectDefaults(effectId), ...patch } },
      ...prevEffects,
    ];
  };

  if (key === 'glassOn') {
    const on = val === true || val === 'on';
    return upsert(TPL_FX_IDS.glass, 'liquid-glass', on, { area: 'Edges' });
  }
  if (key === 'cardGlassOn') {
    const on = val === true || val === 'on';
    return upsert(TPL_FX_IDS.cardGlass, 'liquid-glass', on, { area: 'Corners' });
  }
  if (key === 'lensOn') {
    const on = val === true || val === 'on';
    return upsert(TPL_FX_IDS.lens, 'liquid-lens-sweep', on, {});
  }
  if (key === 'blurOn') {
    const on = val === true || val === 'on';
    return upsert(TPL_FX_IDS.blur, 'dof', on, {});
  }
  if (key === 'fxBloom') {
    const amt = Number(val) || 0;
    return upsert(TPL_FX_IDS.bloom, 'bloom', amt > 0, { intensity: Math.round(amt * 100) });
  }
  if (key === 'fxGrain') {
    const amt = Number(val) || 0;
    return upsert(TPL_FX_IDS.grain, 'grain', amt > 0, { amount: Math.round(amt * 100) });
  }
  if (key === 'fxVignette') {
    const amt = Number(val) || 0;
    return upsert(TPL_FX_IDS.vignette, 'vignette', amt > 0, { amount: Math.round(amt * 100) });
  }
  if (key === 'fxChroma') {
    const amt = Number(val) || 0;
    return upsert(TPL_FX_IDS.chroma, 'rgb-split', amt > 0, { mode: 'radial', offset: Math.round(amt * 120) / 10 });
  }
  return null;
}

/**
 * Syncs edits/toggles/removals of template-seeded effects in the Style -> Effects tab
 * back onto the Align StyleTree AFTER track.values overrides so the Effects tab is
 * always authoritative when an effect is removed or disabled.
 */
export function applyEffectsTabToAlignStyle(
  style: StyleTree,
  effects: ActiveEffect[],
  tpl: AlignTpl,
  trackValues: Record<string, any> = {},
): void {
  const byInst = new Map(effects.map((e) => [e.instanceId, e]));

  const tplStyle = (tpl.style ?? {}) as Record<string, any>;
  if (tplStyle.glass?.on || trackValues.glassOn === 'on' || trackValues.glassOn === true) {
    const fx = byInst.get(TPL_FX_IDS.glass);
    if (!fx || !fx.enabled) {
      style.glass.on = false;
    } else {
      style.glass.on = true;
      if (fx.values.reach !== undefined) style.glass.width = Number(fx.values.reach) / 100;
      if (fx.values.refraction !== undefined) style.glass.refraction = Number(fx.values.refraction) / 100;
      if (fx.values.dispersion !== undefined) style.glass.dispersion = Number(fx.values.dispersion) / 100;
      if (fx.values.glow !== undefined) style.glass.highlight = Number(fx.values.glow) / 100;
    }
  }

  if (tplStyle.cardGlass?.on || trackValues.cardGlassOn === 'on' || trackValues.cardGlassOn === true) {
    const fx = byInst.get(TPL_FX_IDS.cardGlass);
    if (!fx || !fx.enabled) {
      style.cardGlass.on = false;
    } else {
      style.cardGlass.on = true;
      if (fx.values.reach !== undefined) style.cardGlass.width = Number(fx.values.reach) / 100;
      if (fx.values.refraction !== undefined) style.cardGlass.refraction = Number(fx.values.refraction) / 100;
      if (fx.values.dispersion !== undefined) style.cardGlass.dispersion = Number(fx.values.dispersion) / 100;
    }
  }

  if (tplStyle.lens?.on || trackValues.lensOn === 'on' || trackValues.lensOn === true) {
    const fx = byInst.get(TPL_FX_IDS.lens);
    if (!fx || !fx.enabled) {
      style.lens.on = false;
    } else {
      style.lens.on = true;
      if (fx.values.refraction !== undefined) style.lens.refraction = Number(fx.values.refraction);
      if (fx.values.frost !== undefined) style.lens.frost = Number(fx.values.frost);
      if (fx.values.dispersion !== undefined) style.lens.dispersion = Number(fx.values.dispersion);
      if (fx.values.bevel !== undefined) style.lens.bevel = Number(fx.values.bevel);
      if (fx.values.highlight !== undefined) style.lens.highlight = Number(fx.values.highlight);
      if (fx.values.magnify !== undefined) style.lens.magnify = Number(fx.values.magnify);
      if (fx.values.shadow !== undefined) style.lens.shadow = Number(fx.values.shadow);
      if (fx.values.motion !== undefined) style.lens.motion = fx.values.motion;
      if (fx.values.tintA !== undefined) style.lens.tintA = Number(fx.values.tintA);
      if (fx.values.lensColor !== undefined) style.lens.tint = String(fx.values.lensColor);
    }
  }

  if (tplStyle.blur?.on || trackValues.blurOn === 'on' || trackValues.blurOn === true) {
    const fx = byInst.get(TPL_FX_IDS.blur);
    if (!fx || !fx.enabled) {
      style.blur.on = false;
    } else {
      style.blur.on = true;
      if (fx.values.amount !== undefined) style.blur.depth = Number(fx.values.amount) / 100;
      if (fx.values.focusDist !== undefined) style.blur.focus = Number(fx.values.focusDist) / 50 - 1;
    }
  }

  if ((tplStyle.fx?.bloom ?? 0) > 0 || Number(trackValues.fxBloom ?? 0) > 0) {
    const fx = byInst.get(TPL_FX_IDS.bloom);
    style.fx.bloom = fx && fx.enabled ? Number(fx.values.intensity ?? 70) / 100 : 0;
  }

  if ((tplStyle.fx?.grain ?? 0) > 0 || Number(trackValues.fxGrain ?? 0) > 0) {
    const fx = byInst.get(TPL_FX_IDS.grain);
    style.fx.grain = fx && fx.enabled ? Number(fx.values.amount ?? 35) / 100 : 0;
  }

  if ((tplStyle.fx?.vignette ?? 0) > 0 || Number(trackValues.fxVignette ?? 0) > 0) {
    const fx = byInst.get(TPL_FX_IDS.vignette);
    style.fx.vignette = fx && fx.enabled ? Number(fx.values.amount ?? 45) / 100 : 0;
  }

  if ((tplStyle.fx?.chroma ?? 0) > 0 || Number(trackValues.fxChroma ?? 0) > 0) {
    const fx = byInst.get(TPL_FX_IDS.chroma);
    style.fx.chroma = fx && fx.enabled ? Number(fx.values.offset ?? 4) / 12 : 0;
  }
}

export interface AlignStylePreset {
  id: string;
  label: string;
  previewBg: string;
  previewAccent: string;
  previewKind: 'clean' | 'glass' | 'prism' | 'lens' | 'noir' | 'holo' | 'dreamy' | 'film' | 'neon';
  patch: Record<string, any>;
  bgColor?: string;
}

export const ALIGN_STYLE_PRESETS: AlignStylePreset[] = [
  {
    id: 'clean',
    label: 'Clean',
    previewBg: 'linear-gradient(145deg, #2a2d37, #16181f)',
    previewAccent: '#ffffff',
    previewKind: 'clean',
    patch: {
      glassOn: 'off', lensOn: 'off', cardGlassOn: 'off', blurOn: 'off',
      fxBloom: 0, fxGrain: 0, fxVignette: 0, fxChroma: 0,
      fxContrast: 1, fxSaturation: 1, fxExposure: 1,
    },
  },
  {
    id: 'liquid-glass',
    label: 'Liquid glass',
    previewBg: 'linear-gradient(145deg, #1f2b3d, #0f141d)',
    previewAccent: '#bae6fd',
    previewKind: 'glass',
    patch: {
      glassOn: 'on', glassMode: 'per', glassWidth: 0.3, glassRefraction: 0.65,
      glassDispersion: 0.7, glassHighlight: 0.45, glassBulge: 0.4,
      lensOn: 'off', fxBloom: 0.15, fxChroma: 0.12,
    },
  },
  {
    id: 'prism',
    label: 'Prism',
    previewBg: 'linear-gradient(135deg, #1d1b2e, #12121a)',
    previewAccent: '#f472b6',
    previewKind: 'prism',
    patch: {
      glassOn: 'on', glassDispersion: 1.0, glassRefraction: 0.85,
      cardGlassOn: 'on', cardGlassDispersion: 0.9, fxChroma: 0.45, fxBloom: 0.25,
    },
  },
  {
    id: 'liquid-lens',
    label: 'Liquid lens',
    previewBg: 'linear-gradient(145deg, #1a2430, #0d1118)',
    previewAccent: '#93c5fd',
    previewKind: 'lens',
    patch: {
      lensOn: 'on', lensMode: 'glass', lensShape: 'pill', lensMotion: 'sweep',
      lensRefraction: 0.7, lensDispersion: 0.65, lensMagnify: 0.08, lensHighlight: 0.9,
      glassOn: 'off',
    },
  },
  {
    id: 'noir',
    label: 'Noir',
    previewBg: 'radial-gradient(circle at 50% 45%, #323236, #070709)',
    previewAccent: '#e4e4e7',
    previewKind: 'noir',
    bgColor: '#09090b',
    patch: {
      glassOn: 'off', lensOn: 'off',
      fxSaturation: 0.12, fxContrast: 1.28, fxVignette: 0.62, fxGrain: 0.28, fxBloom: 0.12,
    },
  },
  {
    id: 'holographic',
    label: 'Holographic',
    previewBg: 'linear-gradient(135deg, #312e81, #701a75 55%, #0f172a)',
    previewAccent: '#a5f3fc',
    previewKind: 'holo',
    bgColor: '#0d0b1a',
    patch: {
      cardGlassOn: 'on', cardGlassRefraction: 0.75, cardGlassDispersion: 0.95,
      fxBloom: 0.4, fxChroma: 0.38, fxSaturation: 1.25,
    },
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    previewBg: 'radial-gradient(circle at 50% 40%, #6d597a, #241d2b)',
    previewAccent: '#fbcfe8',
    previewKind: 'dreamy',
    patch: {
      blurOn: 'on', blurDepth: 0.38, fxBloom: 0.68, fxSaturation: 1.12, fxExposure: 1.08, fxVignette: 0.22,
    },
  },
  {
    id: 'film',
    label: 'Film',
    previewBg: 'radial-gradient(circle at 50% 45%, #44372c, #171310)',
    previewAccent: '#fcd34d',
    previewKind: 'film',
    patch: {
      fxGrain: 0.36, fxVignette: 0.42, fxContrast: 1.08, fxSaturation: 0.92, fxChroma: 0.14,
    },
  },
  {
    id: 'neon-night',
    label: 'Neon night',
    previewBg: 'radial-gradient(circle at 50% 45%, #1e1b4b, #05060f)',
    previewAccent: '#38bdf8',
    previewKind: 'neon',
    bgColor: '#05060f',
    patch: {
      glassOn: 'on', glassHighlight: 0.65, fxBloom: 0.85, fxChroma: 0.32, fxContrast: 1.18, fxSaturation: 1.35,
    },
  },
];
