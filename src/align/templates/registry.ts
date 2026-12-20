import type { CategoryId, Template, CardPose, Env, P } from './types';
import { SIGNATURE_TEMPLATES } from './catalog/signature';
import { TRANSITION_TEMPLATES } from './catalog/transitions';
import { CAROUSEL_TEMPLATES } from './catalog/carousel';
import { RING_TEMPLATES } from './catalog/ring';
import { RING_PRO_TEMPLATES } from './catalog/ringPro';
import { STACK_TEMPLATES } from './catalog/stack';
import { SHOWCASE3D_TEMPLATES } from './catalog/showcase3d';
import { GLASS_TEMPLATES } from './catalog/glass';
import { GALLERY_TEMPLATES } from './catalog/gallery';
import { KINETIC_TEMPLATES } from './catalog/kinetic';
import { SCULPTURE_TEMPLATES } from './catalog/sculpture';
import { CHOREOGRAPHY_A_TO_E_TEMPLATES } from './catalog/choreographyAtoE';
import { CHOREOGRAPHY_F_TO_J_TEMPLATES } from './catalog/choreographyFtoJ';
import { CLOTH_TEMPLATES } from './catalog/cloth';
import { CINEMATIC_TEMPLATES } from './catalog/cinematic';
import { UNFOLD_TEMPLATES } from './catalog/unfold';
import { TWIST_TEMPLATES } from './catalog/twist';
import { DECK_TEMPLATES } from './catalog/deck';

export const LIQUID_LENS: Template = GLASS_TEMPLATES[0];
/** The reference template catalogue. */

export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'signature', label: 'Signature' },
  { id: 'transitions', label: 'Transitions' },
  { id: 'carousel', label: 'Carousel & Slider' },
  { id: 'ring', label: 'Ring & Orbit' },
  { id: 'stack', label: 'Stack & Grid' },
  { id: '3d', label: '3D Showcase' },
  { id: 'glass', label: 'Liquid Glass' },
  { id: 'gallery', label: 'Infinite Gallery' },
  { id: 'kinetic', label: 'Kinetic' },
  { id: 'sculpture', label: 'Sculpture' },
  { id: 'choreo', label: 'Choreography' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'unfold', label: 'Fold & Unfold' },
  { id: 'twist', label: 'Twist & Spin' },
  { id: 'deck', label: 'Decks & Posters' },
];

/** A gentle horizontal drift — enough to prove the pipeline end to end. */
const placeholderLayout = (i: number, _params: P, env: Env): CardPose => {
  const spread = Math.min(env.n, 7);
  const offset = i - (spread - 1) / 2;
  const phase = (env.p + i / Math.max(1, env.n)) % 1;
  const x = (offset + Math.sin(phase * Math.PI * 2) * 0.35) * (env.w + 0.12);
  return {
    x,
    y: Math.sin(phase * Math.PI * 2 + i) * 0.05,
    z: -Math.abs(offset) * 0.12,
    ry: offset * -0.18,
  };
};

export const PLACEHOLDER_TEMPLATE: Template = {
  id: 'placeholder',
  name: 'Placeholder',
  cat: 'carousel',
  desc: 'A calm horizontal drift through your images.',
  n: 6,
  aspect: 1.5,
  frame: '16:9',
  dur: 10,
  params: [],
  layout: placeholderLayout,
};

/** All templates, in display order. */
export const TEMPLATES: Template[] = [
  ...SIGNATURE_TEMPLATES,
  ...TRANSITION_TEMPLATES,
  // Carousel & Slider
  ...CAROUSEL_TEMPLATES,
  ...CLOTH_TEMPLATES,
  // Ring & Orbit
  ...RING_TEMPLATES,
  ...RING_PRO_TEMPLATES,
  // Stack & Grid
  ...STACK_TEMPLATES,
  ...SHOWCASE3D_TEMPLATES,
  ...GLASS_TEMPLATES,
  ...GALLERY_TEMPLATES,
  ...KINETIC_TEMPLATES,
  ...SCULPTURE_TEMPLATES,
  ...CHOREOGRAPHY_A_TO_E_TEMPLATES,
  ...CHOREOGRAPHY_F_TO_J_TEMPLATES,
  ...CINEMATIC_TEMPLATES,
  ...UNFOLD_TEMPLATES,
  ...TWIST_TEMPLATES,
  ...DECK_TEMPLATES,
];

const BY_ID = new Map<string, Template>([
  [PLACEHOLDER_TEMPLATE.id, PLACEHOLDER_TEMPLATE],
  ...TEMPLATES.map(template => [template.id, template] as const),
]);

/** Look up a template; unknown ids resolve to the placeholder, never to undefined. */
export function byId(id: string): Template {
  return BY_ID.get(id) ?? PLACEHOLDER_TEMPLATE;
}

/** Look up an Align template without falling back to the placeholder. */
export function byIdOrNull(id: string): Template | null {
  return BY_ID.get(id) ?? null;
}

/** Count of templates in one category. */
export function countIn(cat: CategoryId): number {
  return TEMPLATES.filter(t => t.cat === cat).length;
}
