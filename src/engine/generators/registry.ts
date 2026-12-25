import { GREY0_CHOREOGRAPHY_CATEGORIES, GREY0_CHOREOGRAPHY_TEMPLATES, findGrey0ChoreographyTemplate } from './choreography/templates/registry';
import { evaluateGrey0Choreography, type Grey0ChoreographyRequest } from './choreography/Grey0ChoreographyGenerator';
import { GREY0_BLUEPRINT_FAMILIES, evaluateGrey0Blueprint, type Grey0BlueprintFamily, type Grey0BlueprintRequest } from './blueprints';
import { GREY0_BENTO_PRESETS, evaluateGrey0Bento, type Grey0BentoPreset, type Grey0BentoRequest } from './bento';

export interface Grey0TemplateRegistration {
  id: string;
  category: string;
  name: string;
  kind: 'choreography' | 'blueprint' | 'bento';
  evaluate: typeof evaluateGrey0Choreography | typeof evaluateGrey0Blueprint | typeof evaluateGrey0Bento;
}

export class Grey0TemplateRegistry {
  private readonly templates = new Map<string, Grey0TemplateRegistration>();

  constructor() {
    for (const template of GREY0_CHOREOGRAPHY_TEMPLATES) {
      this.templates.set(template.id, {
        id: template.id,
        category: template.cat,
        name: template.name,
        kind: 'choreography',
        evaluate: evaluateGrey0Choreography,
      });
    }
    for (const family of GREY0_BLUEPRINT_FAMILIES) {
      this.templates.set(`grey0-blueprint-${family}`, {
        id: `grey0-blueprint-${family}`,
        category: 'blueprint',
        name: family,
        kind: 'blueprint',
        evaluate: evaluateGrey0Blueprint,
      });
    }
    for (const preset of GREY0_BENTO_PRESETS) {
      this.templates.set(preset.id, {
        id: preset.id,
        category: 'bento',
        name: preset.name,
        kind: 'bento',
        evaluate: evaluateGrey0Bento,
      });
    }
  }

  get(id: string): Grey0TemplateRegistration | undefined {
    return this.templates.get(id);
  }

  list(): Grey0TemplateRegistration[] {
    return [...this.templates.values()];
  }

  listBlueprints(): Grey0BlueprintFamily[] {
    return [...GREY0_BLUEPRINT_FAMILIES];
  }

  listBentoPresets(): Grey0BentoPreset[] {
    return [...GREY0_BENTO_PRESETS];
  }

  evaluate(request: Grey0ChoreographyRequest) {
    return evaluateGrey0Choreography(request);
  }

  evaluateBlueprint(request: Grey0BlueprintRequest) {
    return evaluateGrey0Blueprint(request);
  }

  evaluateBento(request: Grey0BentoRequest) {
    return evaluateGrey0Bento(request);
  }

  resolve(id: string) {
    return findGrey0ChoreographyTemplate(id);
  }

  categories() {
    return GREY0_CHOREOGRAPHY_CATEGORIES.map((category) => ({ ...category }));
  }
}

export const GREY0_TEMPLATE_REGISTRY = new Grey0TemplateRegistry();
