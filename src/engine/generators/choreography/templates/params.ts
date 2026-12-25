import type { Grey0ParameterValue } from '../state/types';
import type { Grey0ControlDefinition, Grey0ControlSection, Grey0RangeControl } from '../state/controls';
import type { Grey0Template } from './types';

/** Every template gets these two, whether it declares them or not. */
export const SPEED_CONTROL: Grey0RangeControl = {
  type: 'range',
  path: 'params.speed',
  label: 'Speed',
  min: -5,
  max: 10,
  step: 0.05,
  def: 1,
  format: 'multiplier',
};

export const COUNT_CONTROL: Grey0RangeControl = {
  type: 'range',
  path: 'params.count',
  label: 'Cards',
  min: 1,
  max: 100,
  step: 1,
  def: 6,
};

/** Match the renderer's per-template card-count default and range. */
export function countControl(template: Grey0Template): Grey0RangeControl {
  return {
    ...COUNT_CONTROL,
    max: Math.max(COUNT_CONTROL.max, template.n),
    def: template.n,
  };
}

/**
 * Which sub-heading a template parameter belongs under, keyed by the part of
 * its name before the first `-`. Anything unlisted lands in "Fine-tune".
 */
const GROUPS: Record<string, string> = {
  speed: 'Motion',
  count: 'Motion',
  gap: 'Layout',
  spread: 'Layout',
  radius: 'Layout',
  rows: 'Layout',
  cols: 'Layout',
  camera: 'Camera',
  angle: 'Camera',
  tilt: 'Camera',
  depth: 'Depth',
  blur: 'Depth',
  bend: 'Bend',
  wave: 'Bend',
  stagger: 'Timing',
  hold: 'Timing',
};

const groupOf = (key: string) => GROUPS[key] ?? 'Fine-tune';

const lastSegment = (path: string) => path.split('.').pop() ?? path;

function automaticGroups(controls: Grey0ControlDefinition[]): Grey0ControlSection[] {
  const buckets = new Map<string, Grey0ControlDefinition[]>();

  for (const control of controls) {
    const key = control.type === 'header' ? '' : lastSegment(control.path);
    const group = key ? groupOf(key) : 'Fine-tune';
    const list = buckets.get(group) ?? [];
    list.push(control);
    buckets.set(group, list);
  }

  return [...buckets].map(([title, groupedControls]) => ({
    id: `p-${title.toLowerCase().replace(/\s+/g, '-')}`,
    title,
    controls: groupedControls,
  }));
}

/** The starting values for a template's parameters. */
export function defaults(template: Grey0Template): Record<string, Grey0ParameterValue> {
  const out: Record<string, Grey0ParameterValue> = {};

  for (const control of [SPEED_CONTROL, countControl(template), ...template.params]) {
    if (control.type === 'header') continue;
    out[lastSegment(control.path)] = control.def;
  }

  return { ...out, ...(template.mods ?? {}) };
}

/**
 * The active template's controls, split into collapsible groups:
 * the shared Motion pair first, then that template's own settings.
 */
export function controlGroups(template: Grey0Template): Grey0ControlSection[] {
  const own = template.params;
  const ownPaths = new Set(
    own.filter(control => control.type !== 'header').map(control => control.path),
  );
  const shared: Grey0ControlDefinition[] = [];
  if (!ownPaths.has(SPEED_CONTROL.path)) shared.push(SPEED_CONTROL);
  if (!template.fixedN && !ownPaths.has('params.count')) shared.push(countControl(template));

  const sections: Grey0ControlSection[] = shared.length
    ? [{ id: 'p-motion', title: 'Motion', controls: shared }]
    : [];

  if (!own.some(control => control.type === 'header')) {
    sections.push(...automaticGroups(own));
    return sections;
  }

  const leading: Grey0ControlDefinition[] = [];
  let current: Grey0ControlSection | undefined;
  let explicitIndex = 0;

  for (const control of own) {
    if (control.type === 'header') {
      if (current) sections.push(current);
      const slug = control.label.toLowerCase().replace(/\s+/g, '-');
      current = {
        id: `p-${slug}-${explicitIndex++}`,
        title: control.label,
        controls: [],
      };
    } else if (current) {
      current.controls.push(control);
    } else {
      leading.push(control);
    }
  }

  if (current) sections.push(current);
  const insertionPoint = sections.length && sections[0].id === 'p-motion' ? 1 : 0;
  sections.splice(insertionPoint, 0, ...automaticGroups(leading));

  return sections;
}



