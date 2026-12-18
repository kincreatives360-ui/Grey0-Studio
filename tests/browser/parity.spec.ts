import { test, expect } from '@playwright/test';

test('shared orbit template renders and moves in Pixi, Three and Studio @parity', async ({ page }, info) => {
  await page.goto('/tests/browser/parity.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const metrics = await page.evaluate(() => (window as unknown as { parityMetrics: { engine: string; count: number; x: number; y: number; motion: number }[] }).parityMetrics);
  const comparisons = await page.evaluate(() => (window as unknown as { parityComparisons: { engine: string; iou: number; colorDifference: number }[] }).parityComparisons);
  await info.attach('comparisons.json', { body: JSON.stringify(comparisons, null, 2), contentType: 'application/json' });
  for (const comparison of comparisons) {
    expect(comparison.iou, comparison.engine).toBeGreaterThan(0.8);
    expect(comparison.colorDifference, comparison.engine).toBeLessThan(25);
  }
  await info.attach('parity.json', { body: JSON.stringify(metrics, null, 2), contentType: 'application/json' });
  for (const metric of metrics) {
    expect(metric.count, metric.engine).toBeGreaterThan(1000);
    expect(metric.motion, metric.engine).toBeGreaterThan(0.1);
    expect(Math.abs(metric.x - 320), metric.engine).toBeLessThan(100);
    expect(Math.abs(metric.y - 180), metric.engine).toBeLessThan(80);
  }
  const counts = metrics.map((m) => m.count);
  expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(3);
});

test('Studio releases scene and effect resources across repeated large edits @performance', async ({ page }, info) => {
  await page.goto('/tests/browser/parity.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const cycles = await page.evaluate(() => (window as unknown as { probeResources: () => {
    populated: { geometries: number; textures: number; entries: number; effects: number };
    cleared: { geometries: number; textures: number; entries: number; effects: number };
  }[] }).probeResources());
  await info.attach('resources.json', { body: JSON.stringify(cycles, null, 2), contentType: 'application/json' });
  for (const cycle of cycles) {
    expect(cycle.populated.entries).toBe(100);
    expect(cycle.populated.effects).toBeGreaterThan(0);
    expect(cycle.cleared.entries).toBe(0);
    expect(cycle.cleared.effects).toBe(0);
  }
  expect(cycles.at(-1)!.cleared.textures).toBeLessThanOrEqual(cycles[0].cleared.textures + 2);
  expect(cycles.at(-1)!.cleared.geometries).toBeLessThanOrEqual(cycles[0].cleared.geometries + 2);
});
