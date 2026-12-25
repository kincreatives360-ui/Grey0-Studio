import type { Grey0Template, Grey0CardPose, Grey0TemplateEnvironment, Grey0TemplateParameters } from '../types';
import { TAU, rel, stripFill, wrapFade, num } from '../kit';
import { adaptReferenceControls } from '../referenceControls';
import type { Grey0ReferenceControl, Grey0ReferenceRangeControl } from '../referenceControls';

const range = (key: string, label: string, min: number, max: number, def: number, step = 0.01): Grey0ReferenceRangeControl => ({ key, label, type: 'range', min, max, step, def });
const group = (name: string): Grey0ReferenceControl => ({ group: name });
const params = (controls: Grey0ReferenceControl[]) => adaptReferenceControls(controls);

function clothFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment) {
  const fill = stripFill(E, E.vx * 1.5 + E.w, E.w * num(_P.spacing, 0.82));
  return { m: fill.m, count: fill.m };
}

function clothLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const x = r * E.w * num(Grey0TemplateParameters.spacing, 0.82);
  const phase = TAU * (E.p * 1.4 + i * 0.11);
  const edge = Math.max(0, 1 - Math.abs(x) / Math.max(E.vx, 0.1));
  return {
    x,
    y: Math.sin(phase + x * 0.5) * num(Grey0TemplateParameters.flutter, 0.18) * E.h * 0.08,
    z: -0.18 + Math.cos(phase * 0.6 + x) * num(Grey0TemplateParameters.drape, 0.34) * edge * 0.08,
    ry: Math.sin(phase + x) * num(Grey0TemplateParameters.drape, 0.34) * edge * 0.07,
    bend: Math.sin(phase * 0.8 + x * 0.9) * num(Grey0TemplateParameters.fold, 0.2) * 0.45,
    b: 0.92 + Math.cos(phase + x * 0.5) * 0.08,
    o: wrapFade(r, E.m),
    glareP: E.p * 2.8 + r * 0.35,
  };
}

export const GREY0_CLOTH_TEMPLATES: Grey0Template[] = [{
  id: 'cloth-carousel',
  name: 'Cloth Carousel',
  cat: 'carousel',
  desc: 'Posters glide in a loop with a soft drape, woven surface and moving fabric sheen.',
  n: 10,
  aspect: 0.72,
  cardH: 1.05,
  dur: 12,
  frame: '16:9',
  kind: 'cloth',
  resBoost: 1.2,
  params: params([
    group('Layout'), range('spacing', 'Poster spacing', 0.5, 1.3, 0.82),
    group('Fabric'), range('cloth', 'Drape', 0, 1.4, 0.7), range('flutter', 'Flutter', 0, 1, 0.35), range('fold', 'Fold', 0, 1, 0.42),
    range('weave', 'Weave detail', 0, 1, 0.65), range('sheen', 'Fabric sheen', 0, 1, 0.55),
    group('Motion'), range('breeze', 'Breeze', 0, 1, 0.3),
  ]),
  fill: clothFill,
  layout: clothLayout,
}];



