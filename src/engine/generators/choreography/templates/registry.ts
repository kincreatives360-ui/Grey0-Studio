import type { Grey0ChoreographyCategory, Grey0Template, Grey0CardPose, Grey0TemplateEnvironment, Grey0TemplateParameters } from './types';
import { GREY0_SIGNATURE_TEMPLATES } from './catalog/signature';
import { GREY0_TRANSITION_TEMPLATES } from './catalog/transitions';
import { GREY0_CAROUSEL_TEMPLATES } from './catalog/carousel';
import { GREY0_RING_TEMPLATES } from './catalog/ring';
import { GREY0_RING_PRO_TEMPLATES } from './catalog/ringPro';
import { GREY0_STACK_TEMPLATES } from './catalog/stack';
import { GREY0_SHOWCASE3D_TEMPLATES } from './catalog/showcase3d';
import { GREY0_GLASS_TEMPLATES } from './catalog/glass';
import { GREY0_GALLERY_TEMPLATES } from './catalog/gallery';
import { GREY0_KINETIC_TEMPLATES } from './catalog/kinetic';
import { GREY0_SCULPTURE_TEMPLATES } from './catalog/sculpture';
import { GREY0_CHOREOGRAPHY_A_TO_E_TEMPLATES } from './catalog/choreographyAtoE';
import { GREY0_CHOREOGRAPHY_F_TO_J_TEMPLATES } from './catalog/choreographyFtoJ';
import { GREY0_CLOTH_TEMPLATES } from './catalog/cloth';
import { GREY0_CINEMATIC_TEMPLATES } from './catalog/cinematic';
import { GREY0_UNFOLD_TEMPLATES } from './catalog/unfold';
import { GREY0_TWIST_TEMPLATES } from './catalog/twist';
import { GREY0_DECK_TEMPLATES } from './catalog/deck';

export const GREY0_CHOREOGRAPHY_CATEGORIES: Array<{ id: Grey0ChoreographyCategory; label: string }> = [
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

const GREY0_CATALOG_SOURCE: Grey0Template[] = [
  ...GREY0_SIGNATURE_TEMPLATES,
  ...GREY0_TRANSITION_TEMPLATES,
  ...GREY0_CAROUSEL_TEMPLATES,
  ...GREY0_CLOTH_TEMPLATES,
  ...GREY0_RING_TEMPLATES,
  ...GREY0_RING_PRO_TEMPLATES,
  ...GREY0_STACK_TEMPLATES,
  ...GREY0_SHOWCASE3D_TEMPLATES,
  ...GREY0_GLASS_TEMPLATES,
  ...GREY0_GALLERY_TEMPLATES,
  ...GREY0_KINETIC_TEMPLATES,
  ...GREY0_SCULPTURE_TEMPLATES,
  ...GREY0_CHOREOGRAPHY_A_TO_E_TEMPLATES,
  ...GREY0_CHOREOGRAPHY_F_TO_J_TEMPLATES,
  ...GREY0_CINEMATIC_TEMPLATES,
  ...GREY0_UNFOLD_TEMPLATES,
  ...GREY0_TWIST_TEMPLATES,
  ...GREY0_DECK_TEMPLATES,
];

const grey0PlaceholderLayout = (index: number, _params: Grey0TemplateParameters, environment: Grey0TemplateEnvironment): Grey0CardPose => {
  const spread = Math.min(environment.n, 7);
  const offset = index - (spread - 1) / 2;
  const phase = (environment.p + index / Math.max(1, environment.n)) % 1;
  return {
    x: (offset + Math.sin(phase * Math.PI * 2) * 0.35) * (environment.w + 0.12),
    y: Math.sin(phase * Math.PI * 2 + index) * 0.05,
    z: -Math.abs(offset) * 0.12,
    ry: offset * -0.18,
  };
};

export const GREY0_PLACEHOLDER_TEMPLATE: Grey0Template = {
  id: 'grey0-placeholder',
  name: 'Grey0 Placeholder',
  cat: 'carousel',
  desc: 'A calm horizontal drift through the active media.',
  n: 6,
  aspect: 1.5,
  frame: '16:9',
  dur: 10,
  params: [],
  layout: grey0PlaceholderLayout,
};

export const GREY0_CHOREOGRAPHY_TEMPLATES: Grey0Template[] = [
  GREY0_PLACEHOLDER_TEMPLATE,
  ...GREY0_CATALOG_SOURCE.map((template) => ({ ...template, id: `grey0-${template.id}` })),
];

const GREY0_TEMPLATE_BY_ID = new Map(GREY0_CHOREOGRAPHY_TEMPLATES.map((template) => [template.id, template]));

export function findGrey0ChoreographyTemplate(id: string): Grey0Template {
  return GREY0_TEMPLATE_BY_ID.get(id) ?? GREY0_PLACEHOLDER_TEMPLATE;
}

export function findGrey0ChoreographyTemplateOrNull(id: string): Grey0Template | null {
  return GREY0_TEMPLATE_BY_ID.get(id) ?? null;
}

export function countGrey0ChoreographyTemplates(category?: Grey0ChoreographyCategory): number {
  return category
    ? GREY0_CHOREOGRAPHY_TEMPLATES.filter((template) => template.cat === category).length
    : GREY0_CHOREOGRAPHY_TEMPLATES.length;
}

