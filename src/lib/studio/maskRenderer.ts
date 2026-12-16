import * as THREE from 'three';
import type { StudioMaskConfig, StudioTextConfig } from './types';

const DEG = Math.PI / 180;

/**
 * Builds a reusable Three.js alphaMap CanvasTexture for Shape Masks and
 * Text-as-Mask (Track Matte). White = visible, Black = hidden.
 */
export function buildStudioAlphaMaskTexture(
  mask: StudioMaskConfig,
  textSource?: StudioTextConfig,
): THREE.CanvasTexture | null {
  if (!mask.enabled || mask.kind === 'none' || mask.kind === 'portal3d') return null;

  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;

  const bg = mask.invert ? '#ffffff' : '#000000';
  const fg = mask.invert ? '#000000' : '#ffffff';

  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);

  if (mask.feather > 0) {
    g.filter = `blur(${Math.min(48, mask.feather * 1.5)}px)`;
  }

  g.save();
  const cx = size * 0.5 + ((mask.x ?? 0) / 100) * size * 0.5;
  const cy = size * 0.5 + ((mask.y ?? 0) / 100) * size * 0.5;
  const sc = Math.max(0.05, mask.scale ?? 0.85);
  g.translate(cx, cy);
  g.rotate((mask.rotation ?? 0) * DEG);
  g.scale(sc, sc);
  g.fillStyle = fg;

  if (mask.kind === 'text' && textSource) {
    const weight = textSource.style === 'Bold' ? 700 : textSource.style === 'Medium' ? 500 : 400;
    const fSize = Math.max(36, Math.min(220, textSource.fontSize * 1.8));
    g.font = `${weight} ${fSize}px "${textSource.font}", Inter, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lines = (textSource.content || 'MASK').split('\n');
    const lh = fSize * 1.1;
    lines.forEach((line, idx) => {
      g.fillText(line, 0, (idx - (lines.length - 1) / 2) * lh);
    });
  } else {
    const shape = mask.shape ?? 'circle';
    const r = size * 0.42;
    g.beginPath();
    if (shape === 'circle') {
      g.arc(0, 0, r, 0, Math.PI * 2);
    } else if (shape === 'pill') {
      g.roundRect(-r, -r * 0.56, r * 2, r * 1.12, r * 0.56);
    } else if (shape === 'rect') {
      g.roundRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8, 36);
    } else if (shape === 'arch') {
      g.moveTo(-r * 0.8, r * 0.95);
      g.lineTo(-r * 0.8, -r * 0.15);
      g.arc(0, -r * 0.15, r * 0.8, Math.PI, 0, false);
      g.lineTo(r * 0.8, r * 0.95);
      g.closePath();
    } else if (shape === 'star') {
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
    } else if (shape === 'wipe') {
      g.rect(-size, -size, size, size * 2);
    }
    g.fill();
  }

  g.restore();
  g.filter = 'none';

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a world-space Three.js clipping plane for 3D Portal Slice masks.
 */
export function buildPortalClippingPlane(mask: StudioMaskConfig): THREE.Plane | null {
  if (!mask.enabled || mask.kind !== 'portal3d') return null;
  const sign = mask.invert ? -1 : 1;
  const axis = mask.portalAxis ?? 'y';
  const offset = mask.portalOffset ?? 0;
  const normal =
    axis === 'x'
      ? new THREE.Vector3(sign, 0, 0)
      : axis === 'z'
        ? new THREE.Vector3(0, 0, sign)
        : new THREE.Vector3(0, sign, 0);
  return new THREE.Plane(normal, -offset * sign);
}
