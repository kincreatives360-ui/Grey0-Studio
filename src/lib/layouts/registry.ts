import { neutralPose, type LayoutDef, type LayoutEvalContext, type StudioLayoutId } from './types';
import { gridLayout, parallaxLayout, stripLayout } from './gridLayouts';
import { arcLayout, helixLayout, ringLayout, sphereLayout } from './radialLayouts';
import { scatterLayout, splineLayout, stackLayout } from './organicLayouts';
import type { Pose3D } from '@/lib/behaviors/types';

export const LAYOUT_CATALOG: LayoutDef[] = [
  stripLayout,
  gridLayout,
  parallaxLayout,
  ringLayout,
  arcLayout,
  sphereLayout,
  helixLayout,
  stackLayout,
  scatterLayout,
  splineLayout,
];

const LAYOUT_MAP = new Map<StudioLayoutId, LayoutDef>(LAYOUT_CATALOG.map((l) => [l.id, l]));

export function getLayoutDef(id: StudioLayoutId | string | undefined): LayoutDef | undefined {
  if (!id) return undefined;
  return LAYOUT_MAP.get(id as StudioLayoutId);
}

export function layoutDefaultsFor(id: StudioLayoutId): Record<string, any> {
  const def = LAYOUT_MAP.get(id);
  const out: Record<string, any> = {};
  if (!def) return out;
  for (const c of def.controls) out[c.key] = c.default;
  return out;
}

export function evaluateLayout(
  id: StudioLayoutId,
  index: number,
  count: number,
  values: Record<string, any>,
  ctx: LayoutEvalContext,
): Pose3D {
  const def = LAYOUT_MAP.get(id);
  if (!def) return neutralPose();
  return def.evaluate(index, count, values, ctx);
}
