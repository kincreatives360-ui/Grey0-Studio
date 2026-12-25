import { GREY0_CHOREOGRAPHY_CATEGORIES, GREY0_CHOREOGRAPHY_TEMPLATES, findGrey0ChoreographyTemplate } from './choreography/templates/registry';
import { evaluateGrey0Choreography, type Grey0ChoreographyRequest } from './choreography/Grey0ChoreographyGenerator';

export interface Grey0TemplateRegistration {
  id: string;
  category: string;
  name: string;
  evaluate: typeof evaluateGrey0Choreography;
}

export class Grey0TemplateRegistry {
  private readonly templates = new Map<string, Grey0TemplateRegistration>();

  constructor() {
    for (const template of GREY0_CHOREOGRAPHY_TEMPLATES) {
      this.templates.set(template.id, {
        id: template.id,
        category: template.cat,
        name: template.name,
        evaluate: evaluateGrey0Choreography,
      });
    }
  }

  get(id: string): Grey0TemplateRegistration | undefined {
    return this.templates.get(id);
  }

  list(): Grey0TemplateRegistration[] {
    return [...this.templates.values()];
  }

  evaluate(request: Grey0ChoreographyRequest) {
    return evaluateGrey0Choreography(request);
  }

  resolve(id: string) {
    return findGrey0ChoreographyTemplate(id);
  }

  categories() {
    return GREY0_CHOREOGRAPHY_CATEGORIES.map((category) => ({ ...category }));
  }
}

export const GREY0_TEMPLATE_REGISTRY = new Grey0TemplateRegistry();
