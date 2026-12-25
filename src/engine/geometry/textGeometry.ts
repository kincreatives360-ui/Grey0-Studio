import { CanvasTexture, Group, LinearFilter, PlaneGeometry, SRGBColorSpace } from 'three';

export interface Grey0TextStyle {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  weight?: number;
  padding?: number;
}

export interface Grey0TextGlyphLayout {
  character: string;
  index: number;
  x: number;
  width: number;
  height: number;
}

export function createGrey0TextGlyphGeometry(width = 1, height = 1): PlaneGeometry {
  return new PlaneGeometry(Math.max(0.01, width), Math.max(0.01, height), 1, 1);
}

export function createGrey0TextGlyphTexture(character: string, style: Grey0TextStyle = {}): CanvasTexture {
  const fontSize = Math.max(8, Math.min(512, style.fontSize ?? 96));
  const padding = Math.max(2, style.padding ?? Math.ceil(fontSize * 0.12));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(8, Math.ceil(fontSize * 1.4 + padding * 2));
  canvas.height = Math.ceil(fontSize * 1.5 + padding * 2);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Grey0 text canvas is unavailable.');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = style.color ?? '#ffffff';
  context.font = `${style.weight ?? 500} ${fontSize}px ${style.fontFamily ?? 'Arial, sans-serif'}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(character || ' ', canvas.width / 2, canvas.height / 2, canvas.width - padding * 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function layoutGrey0TextGlyphs(text: string, width = Math.max(1, text.length) * 0.55, height = 1): Grey0TextGlyphLayout[] {
  const characters = Array.from(text);
  const advance = width / Math.max(1, characters.length);
  return characters.map((character, index) => ({
    character, index, x: -width / 2 + advance * (index + 0.5), width: advance * 0.92, height,
  }));
}

export function updateGrey0KineticText(group: Group, timeSec: number, preset: 'charWave' | 'trackingSpread' | 'lineMask' | 'punchPop' = 'charWave'): void {
  const glyphs = group.children;
  const count = Math.max(1, glyphs.length);
  const phase = ((Number.isFinite(timeSec) ? timeSec : 0) % 1 + 1) % 1;
  for (let index = 0; index < glyphs.length; index++) {
    const glyph = glyphs[index];
    const restX = Number(glyph.userData.grey0RestX ?? glyph.position.x);
    const restY = Number(glyph.userData.grey0RestY ?? glyph.position.y);
    const progress = Math.min(1, Math.max(0, phase));
    glyph.position.x = restX;
    glyph.position.y = restY;
    glyph.rotation.z = 0;
    glyph.scale.set(1, 1, 1);
    if (preset === 'charWave') {
      glyph.position.y += Math.sin(timeSec * 4.2 + index * 0.55) * 0.12;
      glyph.rotation.z = Math.cos(timeSec * 4.2 + index * 0.55) * 0.08;
    } else if (preset === 'trackingSpread') {
      glyph.position.x += ((index / Math.max(1, count - 1)) - 0.5) * (1 - progress) * 1.2;
      glyph.visible = progress > 0.02;
    } else if (preset === 'lineMask') {
      glyph.position.y += (1 - progress) * 0.8;
      glyph.visible = progress > 0.02;
    } else {
      const spring = progress <= 0 ? 0 : 1 - Math.exp(-7 * progress) * Math.cos(progress * Math.PI * 2.5);
      glyph.position.y += (1 - spring) * 0.28;
      glyph.scale.setScalar(0.2 + 0.8 * spring);
      glyph.visible = progress > 0.01;
    }
  }
}
