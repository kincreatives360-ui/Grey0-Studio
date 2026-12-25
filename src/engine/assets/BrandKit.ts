import type { Grey0Frame } from '../ir/types';

export interface Grey0BrandKit {
  id: string;
  name: string;
  palette: [string, string, string, string];
  primaryFont: string;
  secondaryFont?: string;
  fontUrls?: Record<string, string>;
  logoAssetId?: string;
  mediaAssetIds: string[];
}

export const GREY0_BUNDLED_FONTS: Record<string, string> = {
  Inter: '/assets/fonts/Inter.ttf',
  'Aeonik Pro': '/assets/fonts/AeonikPro-Regular.otf',
  'Instrument Sans': '/assets/fonts/InstrumentSans.ttf',
  'Instrument Serif': '/assets/fonts/InstrumentSerif.ttf',
  'Space Mono': '/assets/fonts/SpaceMono.ttf',
  Prata: '/assets/fonts/Prata.ttf',
  Tomorrow: '/assets/fonts/Tomorrow-Bold.ttf',
};

export const DEFAULT_GREY0_BRAND_KIT: Grey0BrandKit = {
  id: 'grey0-default-brand',
  name: 'Grey0 Default Brand',
  palette: ['#12141a', '#2b3446', '#4c6ef5', '#f1f3f5'],
  primaryFont: 'Inter',
  secondaryFont: 'Instrument Serif',
  fontUrls: GREY0_BUNDLED_FONTS,
  mediaAssetIds: [
    '/assets/banks/system-203.jpg',
    '/assets/banks/system-210.jpg',
    '/assets/banks/system-207.jpg',
    '/assets/banks/system-204.jpg',
  ],
};

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16) / 255,
      parseInt(clean[1] + clean[1], 16) / 255,
      parseInt(clean[2] + clean[2], 16) / 255,
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    const num = parseInt(clean, 16);
    return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
  }
  return [0.09, 0.1, 0.12];
}

const loadedFontCache = new Set<string>();

export async function loadGrey0BrandFonts(brandKit: Grey0BrandKit): Promise<string[]> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return [];
  const loaded: string[] = [];
  const entries = Object.entries(brandKit.fontUrls ?? GREY0_BUNDLED_FONTS);
  const targetNames = new Set([brandKit.primaryFont, brandKit.secondaryFont].filter(Boolean) as string[]);

  for (const [family, url] of entries) {
    if (targetNames.size > 0 && !targetNames.has(family)) continue;
    const key = `${family}|${url}`;
    if (loadedFontCache.has(key)) {
      loaded.push(family);
      continue;
    }
    try {
      const face = new FontFace(family, `url(${url})`);
      await face.load();
      document.fonts.add(face);
      loadedFontCache.add(key);
      loaded.push(family);
    } catch {
      // Font file unavailable in current environment; callers fall back to system sans.
    }
  }
  return loaded;
}

export async function loadGrey0BankManifest(manifestUrl = '/assets/banks/manifest.json'): Promise<string[]> {
  const response = await fetch(manifestUrl);
  if (!response.ok) throw new Error(`Failed to load Grey0 bank manifest: ${response.status}`);
  const data = (await response.json()) as { files?: string[] };
  return (data.files ?? []).map((file) => `/assets/banks/${file}`);
}

export function applyGrey0BrandKitToFrame(frame: Grey0Frame, brandKit: Grey0BrandKit): Grey0Frame {
  if (brandKit.palette.length > 0 && !frame.background.transparent) {
    frame.background.colors = brandKit.palette.map(hexToRgbTuple);
  }
  for (let i = 0; i < frame.nodes.length; i++) {
    const node = frame.nodes[i];
    if (node.kind === 'text') {
      node.material.parameters.fontFamily = brandKit.primaryFont;
      if (brandKit.palette[3]) node.material.parameters.color = brandKit.palette[3];
    } else if (node.kind === 'card' && brandKit.mediaAssetIds.length > 0 && !node.assetId) {
      node.assetId = brandKit.mediaAssetIds[i % brandKit.mediaAssetIds.length];
    }
  }
  return frame;
}
