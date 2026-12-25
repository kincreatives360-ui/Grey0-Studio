import { expect, test } from '@playwright/test';
import { DepthFormat, HalfFloatType, RGBAFormat, UnsignedByteType, UnsignedIntType } from 'three';

test.describe('Grey0 Engine Milestones 1A and 1B', () => {
  test('renders deterministic frames and disposes owned GPU resources', async ({ page }) => {
    const browserErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text());
    });
    await page.goto('/tests/browser/grey0-engine.html');
    await page.evaluate(() => window.grey0EngineReady);

    const result = await page.evaluate(() => {
      const engine = window.grey0Engine;
      if (!engine) throw new Error(window.grey0EngineFailure ?? 'Grey0Engine did not initialize.');
      engine.renderAt({ timeSec: 0 });
      const frameAtZero = engine.getCanvas().toDataURL();
      engine.renderAt({ timeSec: 1 });
      const frameAtOne = engine.getCanvas().toDataURL();
      engine.renderAt({ timeSec: 0 });
      const frameAtZeroAgain = engine.getCanvas().toDataURL();
      const beforeDispose = engine.getResourceCounts();
      engine.resize(640, 360, 1);
      const resized = engine.getViewport();
      const canvasSize = { width: engine.getCanvas().width, height: engine.getCanvas().height };
      engine.dispose();
      return {
        frameAtZero,
        frameAtOne,
        frameAtZeroAgain,
        beforeDispose,
        resized,
        canvasSize,
        afterDispose: engine.getResourceCounts(),
      };
    });

    expect(result.frameAtZero).toBeTruthy();
    expect(result.frameAtOne).toBeTruthy();
    expect(result.frameAtZeroAgain).toBe(result.frameAtZero);
    expect(result.frameAtOne).not.toBe(result.frameAtZero);
    expect(result.beforeDispose.geometries).toBeGreaterThan(0);
    expect(result.beforeDispose.textures).toBeGreaterThan(0);
    expect(result.beforeDispose.materials).toBeGreaterThan(0);
    expect(result.resized).toEqual({ width: 640, height: 360, pixelRatio: 1, aspect: 640 / 360 });
    expect(result.canvasSize).toEqual({ width: 640, height: 360 });
    expect(result.afterDispose).toEqual({ geometries: 0, textures: 0, materials: 0 });
    expect(browserErrors).toEqual([]);
  });

  test('validates target formats, transparent output, depth sampling, and refraction order', async ({ page }) => {
    await page.goto('/tests/browser/grey0-engine.html');
    await page.evaluate(() => window.grey0EngineReady);

    const result = await page.evaluate(() => {
      const engine = window.grey0Engine;
      if (!engine) throw new Error(window.grey0EngineFailure ?? 'Grey0Engine did not initialize.');
      engine.renderAt({ timeSec: 0.5 });
      const canvas = engine.getCanvas();
      return {
        diagnostics: engine.getComposerDiagnostics(),
        transparentCorner: engine.readCanvasPixel(2, 2),
        opaqueCard: engine.readCanvasPixel(canvas.width / 2, canvas.height / 2),
      };
    });

    expect(result.diagnostics.framebufferStatus).toBe('complete');
    expect(result.diagnostics.renderTargetStatuses).toEqual({ opaque: 'complete', refraction: 'complete', composite: 'complete' });
    expect(result.diagnostics.colorFormat).toBe(RGBAFormat);
    expect([HalfFloatType, UnsignedByteType]).toContain(result.diagnostics.colorType);
    expect(result.diagnostics.depthTextureFormat).toBe(DepthFormat);
    expect(result.diagnostics.depthTextureType).toBe(UnsignedIntType);
    expect(result.diagnostics.depthTextureAttached).toBe(true);
    expect(result.diagnostics.depthTextureSamples).toBeGreaterThan(0);
    expect(result.diagnostics.refractionMipmaps).toBe(true);
    expect(result.diagnostics.passOrder).toEqual([
      'background',
      'opaque-depth',
      'refraction-transmission',
      'screen-output',
    ]);
    expect(result.diagnostics.glError).toBe(0);
    expect(result.transparentCorner[3]).toBe(0);
    expect(result.opaqueCard[3]).toBeGreaterThan(0);
  });

  test('renders a normalized Grey0 choreography frame through optical passes', async ({ page }) => {
    const browserErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text());
    });
    await page.goto('/tests/browser/grey0-engine.html');
    await page.evaluate(() => window.grey0EngineReady);
    const result = await page.evaluate(() => {
      const engine = window.grey0Engine;
      if (!engine) throw new Error(window.grey0EngineFailure ?? 'Grey0Engine did not initialize.');
      const frame = window.createGrey0ChoreographyFrame('grey0-placeholder', 3.25);
      engine.renderAt({ timeSec: frame.timeSec, frame });
      const flareFrame = window.createGrey0ChoreographyFrame('grey0-flare-duo', 7.5);
      engine.renderAt({ timeSec: flareFrame.timeSec, frame: flareFrame });
      return {
        nodeCount: frame.nodes.length,
        nodeIds: frame.nodes.map((node) => node.id),
        flareEnabled: flareFrame.flare !== null,
        diagnostics: engine.getComposerDiagnostics(),
        centerPixel: engine.readCanvasPixel(engine.getCanvas().width / 2, engine.getCanvas().height / 2),
      };
    });

    expect(result.nodeCount).toBeGreaterThan(0);
    expect(result.flareEnabled).toBe(true);
    expect(result.nodeIds.every((id) => id.startsWith('grey0-'))).toBe(true);
    expect(result.diagnostics.framebufferStatus).toBe('complete');
    expect(result.diagnostics.glError).toBe(0);
    expect(result.diagnostics.passOrder).toEqual(['background', 'opaque-depth', 'refraction-transmission', 'screen-output']);
    expect(result.centerPixel[3]).toBeGreaterThan(0);
    expect(browserErrors).toEqual([]);
  });
});
