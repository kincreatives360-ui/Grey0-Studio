import { defaultsFor, getTemplate, layerCountFor } from '@/templates';
import type { StudioFrame, StudioLayer } from './types';
import { createStudioFrame, createStudioLayer } from './defaults';

export interface DeconstructedTemplateResult {
  frame: StudioFrame;
  layers: StudioLayer[];
  primaryLayerId: string;
}

/**
 * Deconstructs ANY of the 469 existing templates into a user-editable
 * Studio Frame containing a Card Array layer (preserving 100% of the template's
 * native parameters) with expandable individual Card 1..N override slots.
 */
export function deconstructTemplateToShotFrame(
  templateId: string,
  overrideValues?: Record<string, any>,
  dims: { width: number; height: number } = { width: 1080, height: 1350 },
): DeconstructedTemplateResult {
  const template = getTemplate(templateId);
  const resolvedValues = {
    ...defaultsFor(template.meta.id),
    ...(overrideValues ?? {}),
  };
  const cardCount = Math.max(
    1,
    layerCountFor(template.meta.id, resolvedValues, {
      width: dims.width,
      height: dims.height,
      cardAspect: typeof template.meta.cardAspect === 'number' ? template.meta.cardAspect : 4 / 5,
    }),
  );

  const frame = createStudioFrame(`${template.meta.name} Frame`, {
    sourceTemplateId: template.meta.id,
  });

  const arrayLayer = createStudioLayer('card-array', `${template.meta.name} Cards`, {
    parentFrameId: frame.id,
    templateId: template.meta.id,
    templateValues: resolvedValues,
    cardCount,
    cardOverrides: {},
    behaviors: [],
  });

  return {
    frame,
    layers: [arrayLayer],
    primaryLayerId: arrayLayer.id,
  };
}
