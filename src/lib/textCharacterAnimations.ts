import { clamp } from './motion';
import type { RawKineticUnit } from './textLayout';

export const TEXT_CHARACTER_ANIMATIONS = [
  'cursorScramble', 'proofread', 'telegram', 'loupe', 'overtype', 'autocomplete',
  'multiCursor', 'swipe', 't9', 'findAll', 'collaborators', 'liveCaptions',
  'voiceNote', 'speedReader', 'screenReader', 'filament', 'photocopy', 'photon', 'caustics',
  'blurReveal', 'trackingSpread', 'charWave', 'punchPop', 'lineMask',
] as const;

export type TextCharacterAnimation = (typeof TEXT_CHARACTER_ANIMATIONS)[number];

export interface TextCharacterSample {
  text: string;
  x: number;
  y: number;
  alpha: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  color: string;
  blur: number;
}

export interface TextCharacterContext {
  preset: string;
  unit: Pick<RawKineticUnit, 'text' | 'charIndex' | 'timingIndex' | 'restX' | 'restY' | 'width' | 'height'> & Partial<RawKineticUnit>;
  index: number;
  totalUnits: number;
  rawProgress: number;
  localTime: number;
  fontSize: number;
  color: string;
  accent: string;
  distance?: number;
  easedProgress?: number;
}

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'is', 'as', 'it']);
const FIND_ORDER = 'etaoinshrdlucmfwypvbgkjqxz';
const GLYPHS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>=+*';
const QWERTY_ROW: Record<string, number> = Object.fromEntries([
  ...'1234567890'.split('').map((char) => [char, 0.95]),
  ...'qwertyuiop'.split('').map((char) => [char, 0.7]),
  ...'asdfghjkl'.split('').map((char) => [char, 0.42]),
  ...'zxcvbnm'.split('').map((char) => [char, 0.14]),
]);

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function mixColor(a: string, b: string, amount: number): string {
  const parse = (hex: string) => {
    let clean = hex.trim().replace(/^#/, '');
    if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    return [0, 2, 4].map((offset) => parseInt(clean.slice(offset, offset + 2), 16) || 0);
  };
  const ca = parse(a);
  const cb = parse(b);
  const t = clamp(amount, 0, 1);
  return `#${ca.map((n, i) => Math.round(n + (cb[i] - n) * t).toString(16).padStart(2, '0')).join('')}`;
}

function sample(text: string, x: number, y: number, alpha: number, color: string, scaleX = 1, scaleY = 1, rotation = 0, blur = 0): TextCharacterSample {
  return { text, x, y, alpha: clamp(alpha, 0, 1), color, scaleX, scaleY, rotation, blur };
}

export function sampleTextCharacter(ctx: TextCharacterContext): TextCharacterSample | null {
  const { preset, unit, index, totalUnits, rawProgress, localTime, fontSize, color, accent, distance = 36, easedProgress } = ctx;
  if (!(TEXT_CHARACTER_ANIMATIONS as readonly string[]).includes(preset)) return null;
  const p = clamp(easedProgress ?? rawProgress, 0, 1);
  const lineIndex = unit.lineIndex ?? 0;
  const lineLength = Math.max(1, unit.lineLength ?? 1);
  const wordIndex = unit.wordIndex ?? 0;
  const wordLength = Math.max(1, unit.wordLength ?? 1);
  const charIndex = unit.charIndex ?? 0;
  const lineTime = Math.max(0, localTime - lineIndex * 0.18);
  const charP = clamp(lineTime / Math.max(0.12, lineLength * 0.035), 0, 1);
  const wordP = clamp((lineTime - wordIndex * 0.08) / Math.max(0.12, wordLength * 0.035), 0, 1);
  const char = unit.text;
  const seed = lineIndex * 101 + charIndex * 17 + index;

  switch (preset as TextCharacterAnimation) {
    case 'cursorScramble': {
      const head = lineTime / 0.035;
      const distance = head - unit.charIndex;
      if (distance >= 0) return sample(char, unit.restX, unit.restY, distance / 4, color);
      if (distance > -3 && !/^\s+$/.test(char)) {
        const tick = Math.floor(localTime / 0.05) + seed;
        return sample(GLYPHS[Math.floor(hash01(tick) * GLYPHS.length)], unit.restX, unit.restY, 0.4, color);
      }
      return sample(char, unit.restX, unit.restY, 0, color);
    }
    case 'proofread': {
      const isMistake = unit.charIndex % 13 === 5 && /\p{L}/u.test(char);
      const wrong = isMistake ? String.fromCharCode(97 + ((char.toLowerCase().charCodeAt(0) - 96) % 26)) : char;
      const pass = clamp(localTime / Math.max(0.5, unit.lineLength * 0.04 + 0.24), 0, 1);
      if (pass < 0.58) return sample(wrong, unit.restX, unit.restY, rawProgress < 0 ? 0 : 1, isMistake ? accent : color);
      const mend = clamp((pass - 0.58) / 0.42, 0, 1);
      return sample(char, unit.restX, unit.restY - (1 - mend) * fontSize * 0.24, 1, isMistake ? mixColor(accent, color, mend) : color);
    }
    case 'telegram': {
      const packed = unit.restX * 0.76;
      const isSmall = SMALL_WORDS.has(char.toLowerCase());
      const reveal = isSmall ? clamp((lineTime - 0.45) / 0.55, 0, 1) : clamp(p * 1.8, 0, 1);
      return sample(char, unit.restX + (packed - unit.restX) * (isSmall ? 0 : 1 - reveal), unit.restY + (isSmall ? (1 - reveal) * fontSize * 0.3 : 0), reveal, color);
    }
    case 'loupe': {
      const normalized = unit.lineLength > 1 ? unit.charIndex / (unit.lineLength - 1) : 0.5;
      const lens = ((lineTime * 0.9) % 1.4) - 0.2;
      const d = (normalized - lens) * 5.2;
      const bell = Math.exp(-d * d);
      const scale = 1 + 0.9 * bell;
      const push = 0.9 * fontSize * 0.42 * (1 + Math.tanh(d)) * 0.28;
      const tint = bell > 0.2 ? bell : (d < 0 ? clamp(1 + d * 0.4, 0, 1) : 0);
      return sample(char, unit.restX + push, unit.restY - (scale - 1) * fontSize * 0.35, (1.6 - d) / 0.7, mixColor(color, accent, tint), scale);
    }
    case 'overtype': {
      const strike = clamp((p - 0.05) * 3.5, 0, 1);
      return sample(char, unit.restX, unit.restY - (1 - strike) * fontSize * 0.12, strike > 0.02 ? 1 : 0.22, strike > 0.02 ? color : mixColor(color, '#888888', 0.5), 1, 1 + (1 - strike) * 0.12, (1 - strike) * 0.08);
    }
    case 'autocomplete': {
      const head = lineTime / 0.04;
      const distance = unit.charIndex - head;
      const ghost = distance > 0 && distance < 5;
      return sample(char, unit.restX + (ghost ? (1 - distance / 5) * fontSize * 0.08 : 0), unit.restY, distance <= 0 ? 1 : ghost ? 0.4 * (1 - distance / 5) : 0, color);
    }
    case 'multiCursor': {
      const local = lineTime - unit.wordIndex * 0.08;
      const typed = clamp((local * 2.2 - unit.wordCharIndex * 0.035) * 2.2, 0, 1);
      return sample(char, unit.restX, unit.restY, typed > 0.3 ? 1 : 0, typed > 0.3 && typed < 0.48 ? accent : color);
    }
    case 'swipe': {
      const row = QWERTY_ROW[char.toLowerCase()] ?? 0.3;
      const pass = clamp(wordP * 1.5, 0, 1);
      const commit = clamp((wordP - 0.55) / 0.35, 0, 1);
      return sample(char, unit.restX, unit.restY - Math.sin(pass * Math.PI) * (row - 0.4) * fontSize * 0.18, pass < 0.1 ? 0 : 0.4 + 0.6 * commit, mixColor(accent, color, commit));
    }
    case 't9': {
      const composing = wordP > 0.05 && wordP < 0.72;
      const step = ((Math.floor(localTime * 8 + wordIndex) % 3) + 3) % 3;
      const shown = composing && (unit.wordCharIndex ?? 0) === 0 && /\p{L}/u.test(char)
        ? String.fromCharCode(97 + ((((char.toLowerCase().charCodeAt(0) - 96 + step) % 26) + 26) % 26))
        : char;
      return sample(shown, unit.restX, unit.restY, composing ? 1 : wordP >= 0.72 ? 1 : 0, composing ? accent : color);
    }
    case 'findAll': {
      const rank = FIND_ORDER.indexOf(char.toLowerCase());
      const hit = (rank < 0 ? 0.85 : rank / FIND_ORDER.length) * 0.75;
      const decay = clamp((localTime - hit) / 0.45, 0, 1);
      return sample(char, unit.restX, unit.restY, localTime < hit ? 0 : 1, mixColor(accent, color, decay), 1 + (1 - decay) * 0.08);
    }
    case 'collaborators': {
      const writer = ['#ff5d8f', '#4aa3ff', '#ffb020'][unit.wordIndex % 3];
      const reveal = clamp((wordP - 0.15) / 0.65, 0, 1);
      return sample(char, unit.restX, unit.restY, wordP > 0.05 ? 1 : 0, mixColor(writer, color, reveal));
    }
    case 'liveCaptions': {
      const burst = Math.floor(unit.charIndex / 3) * 0.12;
      const reveal = clamp((lineTime * 1.1 - burst) * 4, 0, 1);
      return sample(char, unit.restX, unit.restY + clamp(1 - lineTime * 0.9, 0, 1) * fontSize * 0.45, reveal > 0.2 ? 1 : 0, color);
    }
    case 'voiceNote': {
      const vowel = 'aeiou'.includes(char.toLowerCase());
      const pulse = clamp(wordP / 0.55, 0, 1);
      const reveal = clamp((wordP - 0.5) / 0.35, 0, 1);
      return reveal <= 0.01 && pulse > 0.05
        ? sample(char, unit.restX, unit.restY, 0.85, accent, 0.35, (0.5 + 0.6 * Math.sin(localTime * 22 + index)) * (vowel ? 1 : 0.55))
        : sample(char, unit.restX, unit.restY, reveal, color);
    }
    case 'speedReader': {
      const slide = clamp((wordP - 0.35) / 0.5, 0, 1);
      const eased = 1 - (1 - slide) ** 3;
      const focus = unit.wordCharIndex === Math.min(2, Math.floor(unit.wordLength / 3));
      return sample(char, unit.restX + fontSize * 2.2 * (1 - eased), unit.restY, wordP > 0.05 ? 1 : 0, focus ? mixColor(accent, color, eased) : color);
    }
    case 'screenReader': {
      const focus = clamp(Math.sin(wordP * Math.PI), 0, 1);
      return sample(char, unit.restX, unit.restY, clamp(wordP * 2.5, 0, 1), mixColor(color, accent, focus * 0.85), 1 + focus * 0.08);
    }
    case 'filament': {
      const flicker = hash01(seed + 13) < 0.4 && p < 0.45 ? 0.55 + 0.45 * Math.abs(Math.sin(localTime * 28 + index * 3)) : 1;
      const heat = clamp(p / 0.55, 0, 1);
      const cool = clamp((p - 0.55) / 0.45, 0, 1);
      const warm = heat < 0.5 ? mixColor('#2a0400', accent, heat * 2) : mixColor(accent, '#ffe6b0', (heat - 0.5) * 2);
      return sample(char, unit.restX, unit.restY, clamp(p * 2.8, 0, 1) * flicker, mixColor(warm, color, cool), 1, 1, 0, (1 - cool) * fontSize * 0.08);
    }
    case 'photocopy': {
      const generation = Math.max(0, 6 - Math.floor(p * 6.5));
      const worn = generation / 6;
      return sample(char, unit.restX + (hash01(seed + generation) - 0.5) * 3 * worn, unit.restY + (hash01(seed * 2 + generation) - 0.5) * 2.4 * worn, p > 0.04 ? clamp(1 - worn * 0.25, 0.35, 1) : 0, color, 1 + worn * 0.14, 1 - worn * 0.06);
    }
    case 'photon': {
      const spark = 0.25 + 0.75 * Math.abs(Math.sin(localTime * 22 + hash01(index) * 20)) ** 3;
      const expose = clamp((p - 0.15) / 0.75, 0, 1);
      return sample(char, unit.restX, unit.restY, clamp(expose + (1 - expose) * spark * 0.35, 0, 1), color, 1, 1, 0, (1 - expose) * fontSize * 0.05);
    }
    case 'caustics': {
      const rough = (1 - p) ** 2;
      return sample(char, unit.restX + Math.sin(localTime * 6 + index * 0.9) * fontSize * 0.14 * rough, unit.restY + Math.cos(localTime * 5.2 + index * 1.1) * fontSize * 0.12 * rough, clamp(p * 1.8, 0, 1), mixColor(color, '#ffffff', rough * 0.4), 1 + Math.sin(localTime * 7 + index) * 0.18 * rough, 1 - Math.cos(localTime * 6 + index) * 0.12 * rough);
    }
    case 'blurReveal': {
      const blur = (1 - p) * Math.max(8, fontSize * 0.28);
      return sample(char, unit.restX, unit.restY + (1 - p) * (distance * 0.45), p, color, 1 + (1 - p) * 0.08, 1 + (1 - p) * 0.08, 0, blur);
    }
    case 'trackingSpread': {
      const centerRatio = totalUnits > 1 ? (index / (totalUnits - 1)) - 0.5 : 0;
      const spreadX = centerRatio * (1 - p) * Math.max(24, distance * 2.4);
      return sample(char, unit.restX + spreadX, unit.restY, clamp(p * 1.4, 0, 1), color);
    }
    case 'charWave': {
      const amp = Math.max(6, distance * 0.38);
      const yOff = Math.sin(localTime * 4.2 + index * 0.55) * amp * clamp(p, 0, 1);
      const rot = Math.cos(localTime * 4.2 + index * 0.55) * 0.08 * clamp(p, 0, 1);
      return sample(char, unit.restX, unit.restY + yOff, clamp(p * 1.6, 0, 1), color, 1, 1, rot);
    }
    case 'punchPop': {
      const spring = p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(p * Math.PI * 2.5);
      const sc = 0.2 + 0.8 * spring;
      return sample(char, unit.restX, unit.restY + (1 - spring) * (distance * 0.35), clamp(p * 2.2, 0, 1), color, sc, sc);
    }
    case 'lineMask': {
      const yOff = (1 - p) * Math.max(fontSize * 0.9, distance);
      return sample(char, unit.restX, unit.restY + yOff, clamp(p * 1.5, 0, 1), color);
    }
  }
}

export interface KineticModifierInput {
  x: number;
  y: number;
  alpha: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

export function applyKineticModifiers(
  base: KineticModifierInput,
  opts: {
    index: number;
    totalUnits: number;
    easedP: number;
    localTime: number;
    fade?: number;
    tracking?: number;
    skew?: number;
    waveAmp?: number;
    waveSpeed?: number;
    loopMotion?: boolean;
  },
): KineticModifierInput & { skewX: number } {
  const {
    index,
    totalUnits,
    easedP,
    localTime,
    fade = 1,
    tracking = 0,
    skew = 0,
    waveAmp = 0,
    waveSpeed = 1.6,
    loopMotion = false,
  } = opts;
  const centerRatio = totalUnits > 1 ? (index / (totalUnits - 1)) - 0.5 : 0;
  const trackOffset = tracking ? centerRatio * (1 - easedP) * tracking * 2 : 0;
  const waveEnv = loopMotion ? 1 : Math.sin(clamp(easedP, 0, 1) * Math.PI);
  const waveY = waveAmp ? Math.sin(localTime * waveSpeed * Math.PI * 2 + index * 0.55) * waveAmp * waveEnv : 0;
  const alpha = fade < 1 ? 1 + (base.alpha - 1) * clamp(fade, 0, 1) : base.alpha;
  return {
    x: base.x + trackOffset,
    y: base.y + waveY,
    alpha: clamp(alpha, 0, 1),
    scaleX: base.scaleX,
    scaleY: base.scaleY,
    rotation: base.rotation,
    skewX: skew * (1 - easedP),
  };
}
