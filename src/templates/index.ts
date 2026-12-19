import type { Template } from '@/lib/types';
import { DEFAULT_EASING, type EasingSpec } from '@/lib/easing';
import { carousel, carouselVariants, carouselRefVariants } from './carousel';
import { AlignCanvasTemplate, createAlignCanvasTemplate } from './AlignCanvasTemplate';
import { createAlignCanvasContext, convertLayoutResult, convertCamera, mapParams } from './alignCanvasAdapter';
import { transitionTemplates } from './transitions';
import { carouselTemplates } from './carousels';
import { ringOrbitTemplates } from './ringsOrbits';
import { stackGridTemplates } from './stacksGrids';
import { showcase3dTemplates } from './showcase3d';
import { liquidGlassTemplates } from './liquidGlass';
import { infiniteGalleryTemplates } from './infiniteGallery';
import { kineticTemplates } from './kinetic';
import { sculptureTemplates } from './sculpture';
import { choreographyTemplates } from './choreography';
import { cinematicTemplates } from './cinematic';
import { foldUnfoldTemplates } from './foldUnfold';
import { twistSpinTemplates } from './twistSpin';
import { decksPostersTemplates } from './decksPosters';
import { carousel3dCodropsVariants } from './carousel3dCodrops';
import { wheelVariants } from './wheel';
import { wheelEllipseVariants } from './wheelEllipse';
import { arcVariants } from './arc';
import { orbitVariants } from './orbit';
import { orbit3dVariants } from './orbit3d';
import { spinVariants } from './spin';
import { revolveVariants } from './revolve';
import { stackVariants } from './stack';
import { stackArcVariants } from './stackArc';
import { movoFramesVariants } from './movoFrames';
import { movoPaperVariants } from './movoPaper';
import { movoSphereVariants } from './movoSphere';
import { movoTwistVariants } from './movoTwist';
import { movoShowcaseVariants } from './movoShowcase';
import { movoSliderVariants } from './movoSliders';
import { storiesVariants } from './stories';
import { flickerVariants, flickerRefVariants } from './flicker';
import { fieldVariants } from './field';
import { wipeVariants } from './wipe';
import { wipeRevealVariants } from './wipeReveal';
import { globeVariants } from './globe';
import { globeRefVariants } from './globeRef';
import { coilVariants } from './spiralRef';
import { ringRefVariants, carousel3dRefVariants } from './ring3dRef';
import { spiralVariants } from './spiral';
import { spiralImagesVariants } from './spiralImages';
import { tourVariants } from './tour';
import { gravityVariants } from './gravity';
import { parallaxVariants } from './parallax';
import { scaleVariants } from './scale';
import { proximityVariants } from './proximity';
import { proximityFieldVariants } from './proximityField';
import { storiesFocusVariants } from './storiesFocus';
import { spotlightReelVariants } from './spotlightReel';
import { zoomVariants } from './zoom';
import { bloomVariants } from './bloom';
import { scatterVariants } from './scatter';
import { revealVariants } from './reveal';
import { framesVariants } from './frames';
import { gridVariants } from './grid';
import { blankVariants } from './blank';
import { galleryVariants } from './gallery';
import { tickerVariants } from './ticker';
import { isometricVariants } from './isometric';
import { coverflowVariants } from './coverflow';
import { deckVariants } from './deck';
import { deckRefVariants } from './deckRef';
import { rippleVariants } from './flipgrid';
import { flipVariants } from './flip';
import { magazineVariants } from './magazine';
import { magazineSolidVariants } from './magazineSolid';
import { boxVariants } from './box';
import { surfaceVariants } from './surface';
import { premium3dTemplates } from './premium3d';
import { showcaseVariants } from './showcase';
import { helix3dVariants } from './helix3d';
import { interactiveCardsVariants } from './interactiveCards';
import { spinnerVariants } from './spinner';
import { stickerVariants } from './stickers';
import { unwovenVariants } from './unwoven';
import { imageTube01, imageTube02, fibonacciSphere01 } from './tube3d';
import { scrollAndStacksTemplates } from './horizonx/scrollAndStacks';
import { carouselsAndSlidersTemplates } from './horizonx/carouselsAndSliders';
import { ringsWheelsAndEntrancesTemplates } from './horizonx/ringsWheelsAndEntrances';
import { clothTemplates } from './cloth';


// The reference's complete "3D & Perspective" shelf (12 templates).
// Each item still lives in the geometry file it shares with related presets;
// this array is catalogue composition only.
const perspective3dTemplates: Template[] = [
  surfaceVariants[0],
  surfaceVariants[1],
  surfaceVariants[2],
  premium3dTemplates[2],
  premium3dTemplates[0],
  imageTube01,
  imageTube02,
  helix3dVariants[0],
  premium3dTemplates[1],
  showcaseVariants[0],
  showcaseVariants[1],
  showcaseVariants[2],
  helix3dVariants[1],
  helix3dVariants[2],
  ...clothTemplates,
];

// Order follows the reference catalogue's sidebar.
const rawTemplateList: Template[] = [
  ...interactiveCardsVariants,
  ...spinnerVariants,
  ...stickerVariants,
  ...carouselVariants,
  ...carousel3dCodropsVariants,
  ...Object.values(unwovenVariants),
  ...carouselRefVariants,
  ...arcVariants,
  ...orbitVariants,
  ...orbit3dVariants,
  ...spinVariants,
  ...revolveVariants,
  ...stackVariants,
  ...stackArcVariants,
  ...movoFramesVariants,
  ...movoPaperVariants,
  ...movoSphereVariants,
  ...movoTwistVariants,
  ...movoShowcaseVariants,
  ...movoSliderVariants,
  ...wheelVariants,
  ...wheelEllipseVariants,
  ...fieldVariants,
  ...wipeVariants,
  ...wipeRevealVariants,
  ...storiesVariants,
  ...storiesFocusVariants,
  ...spotlightReelVariants,
  ...flickerVariants,
  ...flickerRefVariants,
  ...globeVariants,
  ...globeRefVariants,
  fibonacciSphere01,
  ...ringRefVariants,
  ...carousel3dRefVariants,
  ...spiralVariants,
  ...coilVariants,
  ...spiralImagesVariants,
  ...tourVariants,
  ...gravityVariants,
  ...parallaxVariants,
  ...scatterVariants,
  ...scaleVariants,
  ...zoomVariants,
  ...bloomVariants,
  ...proximityVariants,
  ...proximityFieldVariants,
  ...revealVariants,
  ...framesVariants,
  ...gridVariants,
  ...blankVariants,
  ...galleryVariants,
  ...tickerVariants,
  ...isometricVariants,
  ...coverflowVariants,
  ...deckVariants,
  ...deckRefVariants,
  ...flipVariants,
  ...magazineVariants,
  ...magazineSolidVariants,
  ...rippleVariants,
  ...boxVariants,
  ...perspective3dTemplates,
  ...scrollAndStacksTemplates,
  ...carouselsAndSlidersTemplates,
  ...ringsWheelsAndEntrancesTemplates,
  // AlignCanvas ported templates
  ...transitionTemplates,
  ...carouselTemplates,
  ...ringOrbitTemplates,
  ...stackGridTemplates,
  ...showcase3dTemplates,
  ...liquidGlassTemplates,
  ...infiniteGalleryTemplates,
  ...kineticTemplates,
  ...sculptureTemplates,
  ...choreographyTemplates,
  ...cinematicTemplates,
  ...foldUnfoldTemplates,
  ...twistSpinTemplates,
  ...decksPostersTemplates,
];

import { enrichTemplateWithCameraControls } from './cameraControls';

function makeResilientTemplate(template: Template): Template {
  const defaultVals: Record<string, any> = {};
  for (const c of template.controls) {
    defaultVals[c.key] = typeof c.default === 'object' && c.default !== null
      ? { ...(c.default as object) }
      : c.default;
  }

  const getSafe = (vals?: Record<string, any>) => {
    if (!vals || typeof vals !== 'object') return defaultVals;
    let hasMissing = false;
    for (const k in defaultVals) {
      if (vals[k] === undefined) {
        hasMissing = true;
        break;
      }
    }
    if (!hasMissing) return vals;
    return { ...defaultVals, ...vals };
  };

  const origTransform = template.transform;
  const origTransform3d = template.transform3d;
  const origCamera = template.camera;
  const origLayerCount = template.layerCount;

  return {
    ...template,
    transform: (frame, index, count, values, ctx) => {
      return origTransform(frame, index, count, getSafe(values), ctx);
    },
    transform3d: origTransform3d ? (frame, index, count, values, ctx) => {
      return origTransform3d(frame, index, count, getSafe(values), ctx);
    } : undefined,
    camera: origCamera ? (values, ctx) => {
      return origCamera(getSafe(values), ctx);
    } : undefined,
    layerCount: origLayerCount ? (values, ctx) => {
      return origLayerCount(getSafe(values), ctx);
    } : undefined,
  };
}

function widenControlRanges(template: Template): Template {
  const isRunwayRef = template.meta.id.startsWith('runway-') || template.meta.name.startsWith('Runway ');
  const controls = template.controls.map((c) => {
    if (c.type !== 'slider' || c.min === undefined || c.max === undefined) return c;
    // Preserve exact reference assertions on Runway cardSize
    if (isRunwayRef && c.key === 'cardSize') return c;
    // Preserve bounded 0..1 / 0..100 opacity, fade, and blur-alpha controls
    if (c.key === 'fade' || c.key === 'opacity' || c.key === 'hold' || c.key === 'focusBlur' || c.key === 'aperture') {
      return c;
    }
    const span = c.max - c.min;
    if (span <= 0) return c;
    const isAngle = c.unit === '°' || /angle|tilt|pan|roll|orbit|rotation/i.test(c.key);
    if (isAngle && c.min <= -180 && c.max >= 180) return c;
    const newMin = c.min < 0 ? Number((c.min * 2.5).toFixed(3)) : c.min;
    const newMax = c.max > 0 ? Number((c.max * 2.5).toFixed(3)) : c.max;
    return {
      ...c,
      min: newMin,
      max: newMax,
    };
  });
  return { ...template, controls };
}

export const templateList: Template[] = rawTemplateList
  .map(enrichTemplateWithCameraControls)
  .map(widenControlRanges)
  .map(makeResilientTemplate);

export const templates: Record<string, Template> = Object.fromEntries(
  templateList.map((t) => [t.meta.id, t])
);

// Templates can remain addressable for persisted scenes while being withheld
// from every picker until their visual quality is ready for the catalogue.
export const catalogTemplateList = templateList.filter(
  (t) => !t.meta.catalogHidden
);

// Group order follows the reference catalogue.
export const templateGroups: { group: string; items: Template[] }[] = (() => {
  const order: string[] = [];
  const map = new Map<string, Template[]>();
  // A renderer is an implementation detail, not a catalogue category. Runway
  // may use WebGL for perspective and Ticker Tilt may use it for a rigid plane,
  // but neither belongs to the same family as Box, Globe or Surface.
  for (const t of catalogTemplateList) {
    const group = (
      t.meta.group === '3D & Perspective' ||
      t.meta.group === 'Globe' ||
      t.meta.group === 'Sphere' ||
      t.meta.group === 'Magazine' ||
      t.meta.group === 'Dock' ||
      t.meta.group === 'Editorial' ||
      t.meta.group === 'Ripple'
    )
      ? t.meta.group
      : t.meta.catalog3d ? `${t.meta.group} 3D` : t.meta.group;
    if (!map.has(group)) { map.set(group, []); order.push(group); }
    map.get(group)!.push(t);
  }

  // Move "3D & Perspective" (and any variant) to the very end of group list
  const pIndex = order.indexOf('3D & Perspective');
  if (pIndex !== -1) {
    order.splice(pIndex, 1);
    order.push('3D & Perspective');
  }

  return order.map((group) => ({ group, items: map.get(group)! }));
})();

export function getTemplate(id: string): Template {
  return templates[id] ?? templates[carousel.meta.id] ?? carousel;
}

// Build the initial value bag from a template's declared defaults.
export function defaultsFor(id: string): Record<string, any> {
  const t = getTemplate(id);
  const values: Record<string, any> = {};
  for (const c of t.controls) {
    // clone objects (xypad) so state is never shared by reference
    values[c.key] = typeof c.default === 'object' && c.default !== null
      ? { ...(c.default as object) }
      : c.default;
  }
  return values;
}

// The easing curve a template ships with (falls back to linear).
export function easingFor(id: string): EasingSpec {
  const spec = getTemplate(id).meta.defaultEasing ?? DEFAULT_EASING;
  return { ...spec }; // clone so state never shares the preset reference
}

// The number of layers a template actually wants. Everything that sizes a
// sprite pool, a thumbnail's pose list or a demo-slot tally must ask HERE, not
// read `values.count` directly — a lattice family derives its cell total from
// the canvas, so the two disagree and any site still reading the control lays
// out a different wall than the stage.
export function layerCountFor(
  id: string,
  values: Record<string, any>,
  ctx: { width: number; height: number; cardAspect?: number },
): number {
  const t = getTemplate(id);
  const derived = t.layerCount?.(values, ctx);
  if (typeof derived === 'number' && Number.isFinite(derived)) return Math.max(1, Math.round(derived));
  return Math.max(1, Math.round(values.count ?? 6));
}
