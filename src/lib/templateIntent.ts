import type { MotionSignature, EnergyLevel, Template } from '@/lib/types';

export type IntentFilterId =
  | 'all'
  | 'favorites'
  | '3d'
  | 'orbit'
  | 'carousel'
  | 'grid'
  | 'flip'
  | 'spiral'
  | 'wave'
  | 'scroll'
  | 'transition';

export interface TemplateProfile {
  motion: MotionSignature;
  energy: EnergyLevel;
  is3D: boolean;
  tags: string[];
}

const profileCache = new WeakMap<Template, TemplateProfile>();

const MOTION_KEYWORDS: Array<[MotionSignature, string[]]> = [
  ['spiral', ['spiral', 'helix', 'coil', 'tube', 'vortex']],
  ['grid', ['grid', 'lattice', 'masonry', 'mosaic', 'isometric', 'tiles']],
  ['flip', ['flip', 'magazine', 'deck', 'hinge', 'book', 'fold']],
  ['transition', ['wipe', 'reveal', 'portal', 'swap', 'rise', 'transition']],
  ['wave', ['wave', 'melt', 'elastic', 'cloth', 'ribbon', 'ripple']],
  ['particle', ['scatter', 'bloom', 'flicker', 'pulse', 'unwoven']],
  ['scroll', ['scroll', 'feed', 'stream', 'ticker', 'elevator', 'marquee']],
  ['orbit', ['orbit', 'ring', 'wheel', 'arc', 'saturn', 'ellipse', 'globe']],
  ['carousel', ['carousel', 'runway', 'slider', 'stories', 'stack', 'coverflow', 'spotlight']],
];

export function profileForTemplate(t: Template): TemplateProfile {
  const cached = profileCache.get(t);
  if (cached) return cached;

  const is3D = t.meta.engine === 'webgl' || Boolean(t.meta.catalog3d);
  const haystack = `${t.meta.id} ${t.meta.name} ${t.meta.group}`.toLowerCase();

  let motion: MotionSignature = t.meta.motionSignature ?? (is3D ? '3d' : 'carousel');
  if (!t.meta.motionSignature) {
    for (const [sig, keys] of MOTION_KEYWORDS) {
      if (keys.some((k) => haystack.includes(k))) {
        motion = sig;
        break;
      }
    }
  }

  let energy: EnergyLevel = t.meta.energy ?? 'dynamic';
  if (!t.meta.energy) {
    if (/calm|slow|gallery|minimal|museum|still/.test(haystack)) energy = 'calm';
    else if (/chaotic|scatter|flicker|burst|unwoven/.test(haystack)) energy = 'chaotic';
  }

  const tags = [
    motion,
    energy,
    is3D ? '3d' : '2d',
    t.meta.group.toLowerCase(),
    ...(t.meta.tags ?? []),
  ];

  const profile: TemplateProfile = { motion, energy, is3D, tags };
  profileCache.set(t, profile);
  return profile;
}

export function filterCatalogTemplates(
  list: Template[],
  opts: { query: string; filter: IntentFilterId; favoriteIds: string[] },
): Template[] {
  const favSet = new Set(opts.favoriteIds);
  const tokens = opts.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return list.filter((t) => {
    const p = profileForTemplate(t);

    if (opts.filter === 'favorites' && !favSet.has(t.meta.id)) return false;
    if (opts.filter === '3d' && !p.is3D) return false;
    if (
      opts.filter !== 'all' &&
      opts.filter !== 'favorites' &&
      opts.filter !== '3d' &&
      p.motion !== opts.filter
    ) {
      return false;
    }

    if (tokens.length === 0) return true;
    const text = `${t.meta.name} ${t.meta.group} ${t.meta.id} ${p.tags.join(' ')}`.toLowerCase();
    return tokens.every((tok) => text.includes(tok));
  });
}

export function similarTemplatesFor(
  list: Template[],
  activeId: string,
  limit = 6,
): Template[] {
  const active = list.find((t) => t.meta.id === activeId);
  if (!active) return [];
  const base = profileForTemplate(active);

  return list
    .filter((t) => t.meta.id !== activeId)
    .map((t) => {
      const p = profileForTemplate(t);
      let score = 0;
      if (p.motion === base.motion) score += 4;
      if (p.is3D === base.is3D) score += 2;
      if (p.energy === base.energy) score += 1;
      if (t.meta.group === active.meta.group) score += 2;
      return { t, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.t);
}
