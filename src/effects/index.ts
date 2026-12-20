import type { Effect } from '@/lib/types';
import { bloom } from './bloom';
import { blur } from './blur';
import { grain } from './grain';
import { halftone } from './halftone';
import { liquidGlass } from './liquidGlass';
import { liquidLensSweep } from './liquidLensSweep';
import { pixelate } from './pixelate';
import { posterize } from './posterize';
import { rgbSplit } from './rgbSplit';
import { scanlines } from './scanlines';
import { tiltShift } from './tiltShift';
import { vignette } from './vignette';
import { wave } from './wave';
import { depthOfField } from './dof';
import { lensDistortion } from './lensDistortion';
import { gradientMap } from './gradientMap';
import { liquidLensLogo } from './liquidLensLogo';
import { liquidLensAscii } from './liquidLensAscii';
import { asciiFx } from './asciiFx';
import { cartoonFx } from './cartoonFx';
import { halation } from './halation';
import { anamorphicFlare } from './anamorphicFlare';
import { filmGateWeave } from './filmGateWeave';
import { reactBitsEffects } from './reactbits';

export const effects: Record<string, Effect> = {
  [grain.meta.id]: grain,
  [vignette.meta.id]: vignette,
  [gradientMap.meta.id]: gradientMap,
  [blur.meta.id]: blur,
  [bloom.meta.id]: bloom,
  [tiltShift.meta.id]: tiltShift,
  [liquidGlass.meta.id]: liquidGlass,
  [liquidLensSweep.meta.id]: liquidLensSweep,
  [liquidLensLogo.meta.id]: liquidLensLogo,
  [liquidLensAscii.meta.id]: liquidLensAscii,
  [depthOfField.meta.id]: depthOfField,
  [lensDistortion.meta.id]: lensDistortion,
  [halftone.meta.id]: halftone,
  [posterize.meta.id]: posterize,
  [scanlines.meta.id]: scanlines,
  [pixelate.meta.id]: pixelate,
  [rgbSplit.meta.id]: rgbSplit,
  [wave.meta.id]: wave,
  [asciiFx.meta.id]: asciiFx,
  [cartoonFx.meta.id]: cartoonFx,
  [halation.meta.id]: halation,
  [anamorphicFlare.meta.id]: anamorphicFlare,
  [filmGateWeave.meta.id]: filmGateWeave,
  ...reactBitsEffects,
};

export const effectList: Effect[] = Object.values(effects);

export function getEffect(id: string): Effect | undefined {
  return effects[id];
}

export function effectDefaults(id: string): Record<string, any> {
  const e = getEffect(id);
  if (!e) return {};
  const values: Record<string, any> = {};
  for (const c of e.controls) {
    values[c.key] = typeof c.default === 'object' && c.default !== null
      ? { ...(c.default as object) }
      : c.default;
  }
  return values;
}
