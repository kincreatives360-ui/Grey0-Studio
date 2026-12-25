import { expect, test } from '@playwright/test';
import { GREY0_SURFACE_KINDS } from '../../src/engine/materials/surfaceCatalog';
import { effects } from '../../src/effects';

test.describe('Grey0 Studio 3A subsystems', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/browser/grey0-studio.html');
    await page.evaluate(() => window.grey0StudioReady);
  });

  test('loads a GLB and its PBR texture cache', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const engine = window.grey0Studio;
      if (!engine) throw new Error(window.grey0StudioFailure ?? 'Engine unavailable');
      const [model, texture] = await Promise.all([
        engine.loadModel('/assets/models/3d/saturn.glb'),
        engine.loadTexture('/assets/models/textures/paint-grey.jpg'),
      ]);
      engine.renderAt({ timeSec: 0 });
      return { meshes: (() => { let n = 0; model.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh) n++; }); return n; })(), texture: texture.image != null, errors: engine.getComposerDiagnostics().glError };
    });
    expect(result.meshes).toBeGreaterThan(0); expect(result.texture).toBe(true); expect(result.errors).toBe(0);
  });

  test('renders procedural crystal geometry', async ({ page }) => {
    const result = await page.evaluate(() => { const e = window.grey0Studio!; const mesh = e.createCrystal(); e.renderAt({ timeSec: 0 }); return { vertices: mesh.geometry.getAttribute('position').count, gl: e.getComposerDiagnostics().glError }; });
    expect(result.vertices).toBeGreaterThan(0); expect(result.gl).toBe(0);
  });

  test('renders procedural ribbon geometry', async ({ page }) => {
    const result = await page.evaluate(() => { const e = window.grey0Studio!; const mesh = e.createRibbon(); e.renderAt({ timeSec: 0 }); return { vertices: mesh.geometry.getAttribute('position').count, gl: e.getComposerDiagnostics().glError }; });
    expect(result.vertices).toBeGreaterThan(0); expect(result.gl).toBe(0);
  });

  test('renders instanced particles', async ({ page }) => {
    const result = await page.evaluate(() => { const e = window.grey0Studio!; const p = e.createParticles(); e.renderAt({ timeSec: 0 }); return { count: p.mesh.count, gl: e.getComposerDiagnostics().glError }; });
    expect(result.count).toBeGreaterThan(0); expect(result.gl).toBe(0);
  });

  test('renders and updates kinetic text', async ({ page }) => {
    const result = await page.evaluate(() => { const e = window.grey0Studio!; const text = e.createKineticText('GREY0'); e.updateKineticText(text, 1.25); e.renderAt({ timeSec: 1.25 }); return { glyphs: text.children.length, gl: e.getComposerDiagnostics().glError }; });
    expect(result.glyphs).toBe(5); expect(result.gl).toBe(0);
  });

  test('compiles all surface materials without shader warnings', async ({ page }) => {
    const warnings: string[] = [];
    page.on('console', (message) => { if (/shader (?:compile|link)|program (?:compile|link)|glsl error/i.test(message.text()) && (message.type() === 'warning' || message.type() === 'error')) warnings.push(message.text()); });
    const results = await page.evaluate(async (kinds) => {
      const e = window.grey0Studio!;
      const outputs = [];
      for (const kind of kinds) { const material = e.createMaterial(kind); outputs.push({ kind, ...(await e.validateMaterial(material)) }); material.dispose(); }
      e.renderAt({ timeSec: 0 });
      return outputs.map(({ kind, ok, error }) => ({ kind, ok, error }));
    }, [...GREY0_SURFACE_KINDS]);
    expect(results).toHaveLength(14); expect(results.filter((r) => !r.ok)).toEqual([]); expect(warnings).toEqual([]);
  });

  test('invalid GLSL returns structured fallback and rendering continues', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const e = window.grey0Studio!;
      const output = await e.createValidatedCustomMaterial({ id: 'grey0-invalid', name: 'Invalid', tint: '#ffffff', roughness: 0.5, metalness: 0, iridescence: 0, clearcoat: 0, noiseScale: 0.5, customGlsl: '#error GREY0_INVALID_SHADER' });
      e.createSurfaceCard('grey0-paper-pbr'); e.renderAt({ timeSec: 0 });
      return { ok: output.ok, fallback: output.fallbackUsed, code: output.error?.code, gl: e.getComposerDiagnostics().glError };
    });
    expect(result.ok).toBe(false); expect(result.fallback).toBe(true); expect(result.code).toMatch(/^GREY0_SHADER_/); expect(result.gl).toBe(0);
  });

  test('combined GLB, crystal, particles and four surface cards render and dispose cleanly', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const e = window.grey0Studio!;
      await e.loadModel('/assets/models/3d/saturn.glb'); e.createCrystal(); e.createParticles();
      e.createSurfaceCard('grey0-liquid-mercury'); e.createSurfaceCard('grey0-holographic-foil'); e.createSurfaceCard('grey0-crt-phosphor');
      const custom = await e.createValidatedCustomMaterial({ id: 'grey0-combined', name: 'Custom', tint: '#aabbff', roughness: 0.3, metalness: 0.2, iridescence: 0.3, clearcoat: 0.4, noiseScale: 0.5 });
      const customCard = e.createSurfaceCard('grey0-paper-pbr', {}, 'custom glsl fallback'); customCard.material = custom.material;
      e.renderAt({ timeSec: 0.75 }); const gl = e.getComposerDiagnostics().glError;
      const before = e.getResourceCounts(); e.dispose();
      return { gl, before, after: e.getResourceCounts() };
    });
    expect(result.gl).toBe(0); expect(result.before.geometries).toBeGreaterThan(0); expect(result.after).toEqual({ geometries: 0, textures: 0, materials: 0 });
  });

  test('solid, gradient, image, and procedural backgrounds render', async ({ page }) => {
    const result = await page.evaluate(() => {
      const e = window.grey0Studio!;
      const frame = (mode: number) => ({ timeSec: 0.4, loopProgress: 0.4, viewport: { width: 640, height: 480, aspect: 4 / 3 }, camera: { fovRadians: Math.PI / 4, position: [0, 0, 6] as [number, number, number], target: [0, 0, 0] as [number, number, number] }, background: { mode, colors: [[0.08, 0.1, 0.15], [0.85, 0.15, 0.22], [0.12, 0.72, 0.6], [0.8, 0.7, 0.2]], phase: 0.4, cycles: 1, scale: 1, angleRadians: 0.5, amount: 1, transparent: false }, nodes: [], shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] }, flare: null, postFx: {}, diagnostics: [] });
      const pixels = [];
      for (const mode of [0, 1, 9]) { e.renderAt({ timeSec: 0.4, frame: frame(mode) }); pixels.push(e.readCanvasPixel(320, 240)); }
      const image = document.createElement('canvas'); image.width = image.height = 2; const ctx = image.getContext('2d')!; ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, 2, 2);
      e.setBackgroundImage(new (window as any).THREE.CanvasTexture(image)); e.renderAt({ timeSec: 0.4, frame: frame(0) }); pixels.push(e.readCanvasPixel(320, 240));
      return { pixels, gl: e.getComposerDiagnostics().glError };
    });
    expect(result.pixels).toHaveLength(4); expect(new Set(result.pixels.map((p) => p.join(','))).size).toBeGreaterThan(1); expect(result.gl).toBe(0);
  });

  test('depth of field samples scene depth and the ordered chain toggles passes', async ({ page }) => {
    const result = await page.evaluate(() => {
      const e = window.grey0Studio!;
      const makeFrame = (passes: Array<{ id: string; enabled: boolean; order: number; parameters?: Record<string, unknown> }>) => ({ timeSec: 0.5, loopProgress: 0.5, viewport: { width: 640, height: 480, aspect: 4 / 3 }, camera: { fovRadians: Math.PI / 4, position: [0, 0, 6] as [number, number, number], target: [0, 0, 0] as [number, number, number] }, background: { mode: 0, colors: [[0.05, 0.05, 0.05]], phase: 0, cycles: 1, scale: 1, angleRadians: 0, amount: 0, transparent: false }, nodes: [], shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] }, flare: null, postFx: {}, postPasses: passes, diagnostics: [] });
      const near = e.createSurfaceCard('grey0-paper-pbr'); near.position.set(-1.25, 0, 1.5);
      const far = e.createSurfaceCard('grey0-paper-pbr'); far.position.set(1.25, 0, -1.5);
      e.renderAt({ timeSec: 0.5, frame: makeFrame([{ id: 'grey0-depth-of-field', enabled: true, order: 0, parameters: { focusDistance: 4.5, strength: 1 } }]) });
      const diagnostics = e.getComposerDiagnostics(); const nearFocus = [e.readCanvasPixel(200, 220), e.readCanvasPixel(220, 240), e.readCanvasPixel(240, 260)];
      e.renderAt({ timeSec: 0.5, frame: makeFrame([{ id: 'grey0-depth-of-field', enabled: true, order: 0, parameters: { focusDistance: 7.5, strength: 1 } }]) });
      const farFocus = [e.readCanvasPixel(200, 220), e.readCanvasPixel(220, 240), e.readCanvasPixel(240, 260)];
      e.renderAt({ timeSec: 0.5, frame: makeFrame([{ id: 'grey0-depth-of-field', enabled: false, order: 0 }, { id: 'grey0-grain', enabled: true, order: 2, parameters: { amount: 100 } }]) });
      return { diagnostics, nearFocus, farFocus, chain: e.getComposerDiagnostics().passOrder };
    });
    expect(result.diagnostics.depthTextureAttached).toBe(true); expect(result.diagnostics.glError).toBe(0); expect(result.chain).toContain('grey0-grain'); expect(result.chain).not.toContain('grey0-depth-of-field');
    expect(result.nearFocus).not.toEqual(result.farFocus);
  });

  test('ported stylize, optical and procedural passes compile and visibly process output', async ({ page }) => {
    const sourceIds = Object.keys(effects);
    const result = await page.evaluate((ids) => {
      const e = window.grey0Studio!;
      const frame = { timeSec: 1.25, loopProgress: 0.5, viewport: { width: 640, height: 480, aspect: 4 / 3 }, camera: { fovRadians: Math.PI / 4, position: [0, 0, 6] as [number, number, number], target: [0, 0, 0] as [number, number, number] }, background: { mode: 1, colors: [[0.05, 0.1, 0.2], [0.9, 0.3, 0.1]], phase: 0.5, cycles: 1, scale: 1, angleRadians: 0.4, amount: 1, transparent: false }, nodes: [], shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] }, flare: null, postFx: {}, postPasses: ids.map((id, order) => ({ id: id.startsWith('rb-') ? `grey0-bg-${id.slice(3)}` : `grey0-${id}`, enabled: true, order, parameters: { amount: 85, mix: 100, intensity: 100, strength: 1 } })), diagnostics: [] };
      e.renderAt({ timeSec: 1.25, frame: { ...frame, postPasses: [] } }); const baseline = e.readCanvasPixel(310, 220);
      e.renderAt({ timeSec: 1.25, frame }); const processed = e.readCanvasPixel(310, 220); return { chain: e.getComposerDiagnostics().passOrder, gl: e.getComposerDiagnostics().glError, baseline, processed };
    }, sourceIds);
    expect(result.chain.filter((id) => id.startsWith('grey0-'))).toHaveLength(sourceIds.length); expect(result.gl).toBe(0); expect(result.processed).not.toEqual(result.baseline);
  });

  test('painted alpha mask scopes a stylize pass and combined chain disposes cleanly', async ({ page }) => {
    const result = await page.evaluate(() => {
      const e = window.grey0Studio!; const maskCanvas = document.createElement('canvas'); maskCanvas.width = maskCanvas.height = 64;
      const ctx = maskCanvas.getContext('2d')!; ctx.fillStyle = 'black'; ctx.fillRect(0, 0, 64, 64); ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 32, 64);
      e.registerMaskAsset('grey0-painted-mask', new (window as any).THREE.CanvasTexture(maskCanvas));
      const frame = { timeSec: 0.7, loopProgress: 0.5, viewport: { width: 640, height: 480, aspect: 4 / 3 }, camera: { fovRadians: Math.PI / 4, position: [0, 0, 6] as [number, number, number], target: [0, 0, 0] as [number, number, number] }, background: { mode: 1, colors: [[0.1, 0.1, 0.15], [0.9, 0.4, 0.2]], phase: 0, cycles: 1, scale: 1, angleRadians: 0, amount: 1, transparent: false }, nodes: [], shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] }, flare: null, postFx: {}, postPasses: [
        { id: 'grey0-depth-of-field', enabled: true, order: 0, parameters: { focusDistance: 4, strength: 0.7 } }, { id: 'grey0-bloom', enabled: true, order: 1, parameters: { amount: 80 } },
        { id: 'grey0-halation', enabled: true, order: 2 }, { id: 'grey0-grain', enabled: true, order: 3 }, { id: 'grey0-halftone', enabled: true, order: 4, maskAssetId: 'grey0-painted-mask', parameters: { amount: 70 } },
        { id: 'grey0-color-grade', enabled: true, order: 5, parameters: { exposure: 1.1, contrast: 1.08, temperature: 0.1, saturation: 1.1, toneMapping: 'aces' } },
      ], diagnostics: [] };
      e.renderAt({ timeSec: 0.7, frame: { ...frame, postPasses: [] } }); const outsideBaseline = e.readCanvasPixel(520, 240);
      const maskFrame = { ...frame, postPasses: [{ id: 'grey0-halftone', enabled: true, order: 0, maskAssetId: 'grey0-painted-mask', parameters: { amount: 100 } }] };
      e.renderAt({ timeSec: 0.7, frame: maskFrame }); const outsideMasked = e.readCanvasPixel(520, 240);
      e.renderAt({ timeSec: 0.7, frame }); const before = e.getResourceCounts(); const chain = e.getComposerDiagnostics().passOrder; const gl = e.getComposerDiagnostics().glError; e.dispose();
      return { chain, gl, after: e.getResourceCounts(), before, outsideBaseline, outsideMasked };
    });
    expect(result.chain.filter((id) => id.startsWith('grey0-')).slice(-6)).toEqual(['grey0-depth-of-field', 'grey0-bloom', 'grey0-halation', 'grey0-grain', 'grey0-halftone', 'grey0-color-grade']);
    expect(result.outsideMasked).toEqual(result.outsideBaseline);
    expect(result.gl).toBe(0); expect(result.after).toEqual({ geometries: 0, textures: 0, materials: 0 });
  });

  test('masked depth-of-field, tilt-shift-depth, and color-grade passes render without crashing', async ({ page }) => {
    const result = await page.evaluate(() => {
      const e = window.grey0Studio!;
      const maskCanvas = document.createElement('canvas'); maskCanvas.width = maskCanvas.height = 64;
      const ctx = maskCanvas.getContext('2d')!; ctx.fillStyle = 'black'; ctx.fillRect(0, 0, 64, 64); ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 32, 64);
      e.registerMaskAsset('grey0-painted-mask', new (window as any).THREE.CanvasTexture(maskCanvas));
      e.createSurfaceCard('grey0-paper-pbr');
      const baseFrame = { timeSec: 0.5, loopProgress: 0.5, viewport: { width: 640, height: 480, aspect: 4 / 3 }, camera: { fovRadians: Math.PI / 4, position: [0, 0, 6] as [number, number, number], target: [0, 0, 0] as [number, number, number] }, background: { mode: 1, colors: [[0.1, 0.12, 0.18], [0.85, 0.35, 0.2]], phase: 0, cycles: 1, scale: 1, angleRadians: 0, amount: 1, transparent: false }, nodes: [], shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] }, flare: null, postFx: {}, postPasses: [], diagnostics: [] as string[] };
      e.renderAt({ timeSec: 0.5, frame: baseFrame });
      const outsideBaseline = e.readCanvasPixel(520, 240);
      e.renderAt({
        timeSec: 0.5,
        frame: {
          ...baseFrame,
          postPasses: [
            { id: 'grey0-depth-of-field', enabled: true, order: 0, maskAssetId: 'grey0-painted-mask', parameters: { focusDistance: 3, strength: 1 } },
            { id: 'grey0-tilt-shift-depth', enabled: true, order: 1, maskAssetId: 'grey0-painted-mask', parameters: { focusDistance: 3, strength: 0.8, tiltBand: 0.15 } },
            { id: 'grey0-color-grade', enabled: true, order: 2, maskAssetId: 'grey0-painted-mask', parameters: { exposure: 2.0, contrast: 1.5, saturation: 0.2 } },
          ],
        },
      });
      const outsideMasked = e.readCanvasPixel(520, 240);
      const gl = e.getComposerDiagnostics().glError;
      return { outsideBaseline, outsideMasked, gl, diagnostics: baseFrame.diagnostics };
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.outsideMasked).toEqual(result.outsideBaseline);
    expect(result.gl).toBe(0);
  });

  test('Grey0Frame dispatches surface cards, crystal mesh, text, and particles', async ({ page }) => {
    const result = await page.evaluate(() => {
      const e = window.grey0Studio!;
      const frame = {
        timeSec: 0.8, loopProgress: 0.4, viewport: { width: 640, height: 480, aspect: 4 / 3 },
        camera: { fovRadians: Math.PI / 4, position: [0, 0, 6] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
        background: { mode: 0, colors: [[0.06, 0.08, 0.12]], phase: 0, cycles: 1, scale: 1, angleRadians: 0, amount: 0, transparent: false },
        nodes: [
          { id: 'grey0-card-mercury', kind: 'card' as const, transform: { position: [-1.4, 0, 0] as [number, number, number], rotation: [0, 0.2, 0, 1] as [number, number, number, number], scale: [1, 1, 1] as [number, number, number] }, material: { id: 'grey0-liquid-mercury', parameters: {} }, geometry: { width: 1, height: 1.3, depth: 0.04, radius: 0.08 }, opacity: 1, fallbackFeatures: [] },
          { id: 'grey0-mesh-crystal', kind: 'mesh' as const, assetId: 'crystal', transform: { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number], scale: [1, 1, 1] as [number, number, number] }, material: { id: 'grey0-holographic-foil', parameters: {} }, geometry: { width: 1, height: 1, depth: 0.24, radius: 0 }, opacity: 1, fallbackFeatures: [] },
          { id: 'grey0-text-title', kind: 'text' as const, transform: { position: [0, 1.3, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number], scale: [0.5, 0.5, 0.5] as [number, number, number] }, material: { id: 'grey0-text', parameters: { text: 'GREY0', animation: 'charWave' } }, geometry: { width: 1, height: 1, depth: 0, radius: 0 }, opacity: 1, fallbackFeatures: [] },
          { id: 'grey0-particles-bg', kind: 'particles' as const, transform: { position: [0, 0, -1] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number], scale: [1, 1, 1] as [number, number, number] }, material: { id: 'grey0-particles', parameters: { count: 40 } }, geometry: { width: 1, height: 1, depth: 1, radius: 0 }, opacity: 1, fallbackFeatures: [] },
        ],
        shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] }, flare: null, postFx: {}, diagnostics: [] as string[],
      };
      e.renderAt({ timeSec: 0.8, frame });
      const gl = e.getComposerDiagnostics().glError;
      const center = e.readCanvasPixel(320, 240);
      e.dispose();
      return { gl, center, after: e.getResourceCounts() };
    });
    expect(result.gl).toBe(0);
    expect(result.center[3]).toBeGreaterThan(0);
    expect(result.after).toEqual({ geometries: 0, textures: 0, materials: 0 });
  });
});
