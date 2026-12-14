import type { ControlDef } from '@/lib/types';

export function controlVisible(
  def: ControlDef,
  values: Record<string, any>,
  allControls?: ControlDef[],
  visited = new Set<string>(),
): boolean {
  const rule = def.visibleWhen;
  if (!rule) return true;
  if (visited.has(def.key)) return false;
  visited.add(def.key);

  if (allControls) {
    const parentDef = allControls.find((c) => c.key === rule.key);
    if (parentDef && !controlVisible(parentDef, values, allControls, visited)) {
      return false;
    }
  }

  const current = values[rule.key];
  if (rule.equals !== undefined) {
    if (rule.equals === true || rule.equals === 'on' || rule.equals === 'yes') {
      if (current !== true && current !== 'on' && current !== 'yes') return false;
    } else if (rule.equals === false || rule.equals === 'off' || rule.equals === 'no') {
      if (current !== false && current !== 'off' && current !== 'no' && current !== undefined) return false;
    } else if (current !== rule.equals) {
      return false;
    }
  }
  if (rule.not !== undefined) {
    if (rule.not === true || rule.not === 'on' || rule.not === 'yes') {
      if (current === true || current === 'on' || current === 'yes') return false;
    } else if (rule.not === false || rule.not === 'off' || rule.not === 'no') {
      if (current === false || current === 'off' || current === 'no' || current === undefined) return false;
    } else if (current === rule.not) {
      return false;
    }
  }
  return true;
}
