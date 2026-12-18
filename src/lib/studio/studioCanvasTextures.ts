import * as THREE from 'three';
import type { StudioShapeConfig, StudioTextConfig } from './types';

export function makePlaceholderTex(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 500;
  const g = c.getContext('2d')!;
  g.fillStyle = '#23232a';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.lineWidth = 4;
  g.strokeRect(8, 8, c.width - 16, c.height - 16);
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.font = '600 56px Inter, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function renderTextCanvas(cfg: StudioTextConfig): { tex: THREE.CanvasTexture; aspect: number } {
  const c = document.createElement('canvas');
  const scale = 2;
  const fontSize = Math.max(12, cfg.fontSize) * scale;
  const weight = cfg.style === 'Bold' ? 700 : cfg.style === 'Medium' ? 500 : cfg.style === 'Light' ? 300 : 400;
  const fontStr = `${weight} ${fontSize}px "${cfg.font}", Inter, system-ui, sans-serif`;
  const lines = (cfg.content || 'Heading').split('\n');
  const measure = c.getContext('2d')!;
  measure.font = fontStr;
  let maxW = 120;
  for (const line of lines) maxW = Math.max(maxW, measure.measureText(line).width);
  const lineH = fontSize * ((cfg.lineHeight || 115) / 100);
  const padX = 48;
  const padY = 36;
  c.width = Math.min(2048, Math.ceil(maxW + padX * 2));
  c.height = Math.min(2048, Math.ceil(lines.length * lineH + padY * 2));

  const g = c.getContext('2d')!;
  if (cfg.pillBackground) {
    g.fillStyle = cfg.pillBackground;
    const r = Math.min(c.height / 2, 36);
    g.beginPath();
    g.roundRect(4, 4, c.width - 8, c.height - 8, r);
    g.fill();
  }
  g.font = fontStr;
  g.textAlign = cfg.align;
  g.textBaseline = 'middle';
  if (cfg.shadowBlur && cfg.shadowBlur > 0) {
    g.shadowBlur = cfg.shadowBlur * scale;
    g.shadowColor = cfg.shadowColor || 'rgba(0,0,0,0.55)';
  }
  const x = cfg.align === 'left' ? padX : cfg.align === 'right' ? c.width - padX : c.width / 2;
  lines.forEach((line, i) => {
    const y = padY + lineH * (i + 0.5);
    if (cfg.strokeWidth && cfg.strokeWidth > 0) {
      g.strokeStyle = cfg.strokeColor || '#000000';
      g.lineWidth = cfg.strokeWidth * scale;
      g.strokeText(line, x, y);
    }
    g.fillStyle = cfg.color || '#ffffff';
    g.fillText(line, x, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return { tex, aspect: c.width / Math.max(1, c.height) };
}

export function renderShapeCanvas(cfg: StudioShapeConfig): { tex: THREE.CanvasTexture; aspect: number } {
  const c = document.createElement('canvas');
  const w = Math.max(64, Math.min(1024, Math.round(cfg.width * 2)));
  const h = Math.max(64, Math.min(1024, Math.round(cfg.height * 2)));
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const pad = Math.max(4, (cfg.strokeWidth ?? 0) * 2 + 4);
  const iw = w - pad * 2;
  const ih = h - pad * 2;

  g.beginPath();
  if (cfg.shape === 'circle' || cfg.shape === 'orb') {
    g.ellipse(w / 2, h / 2, iw / 2, ih / 2, 0, 0, Math.PI * 2);
  } else if (cfg.shape === 'pill') {
    g.roundRect(pad, pad, iw, ih, Math.min(iw, ih) / 2);
  } else if (cfg.shape === 'arch') {
    const r = iw / 2;
    g.moveTo(pad, h - pad);
    g.lineTo(pad, pad + r);
    g.arc(w / 2, pad + r, r, Math.PI, 0, false);
    g.lineTo(w - pad, h - pad);
    g.closePath();
  } else if (cfg.shape === 'line') {
    g.roundRect(pad, h / 2 - Math.max(4, ih * 0.08), iw, Math.max(8, ih * 0.16), 8);
  } else {
    g.roundRect(pad, pad, iw, ih, Math.min(iw / 2, ih / 2, (cfg.cornerRadius ?? 20) * 2));
  }

  if (cfg.shape === 'orb') {
    const grad = g.createRadialGradient(w * 0.35, h * 0.3, iw * 0.08, w / 2, h / 2, Math.max(iw, ih) * 0.52);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, cfg.fill || '#6366f1');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
  } else {
    g.fillStyle = cfg.fill || '#ffffff';
  }
  g.fill();

  if (cfg.strokeWidth && cfg.strokeWidth > 0) {
    g.strokeStyle = cfg.strokeColor || 'rgba(255,255,255,0.45)';
    g.lineWidth = cfg.strokeWidth * 2;
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return { tex, aspect: w / Math.max(1, h) };
}
