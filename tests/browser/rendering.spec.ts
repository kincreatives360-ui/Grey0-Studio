import { test, expect } from '@playwright/test';

for (const engine of ['pixi', 'three', 'studio']) {
  for (const frame of [37, 91]) test(`${engine} frame ${frame} preview and PNG match @visual`, async ({ page }) => {
    await page.goto(`/tests/browser/fixture.html?engine=${engine}&frame=${frame}`);
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
    const data = await page.locator('body').evaluate((el) => ({ ...el.dataset }));
    expect(Number(data.varied)).toBeGreaterThan(1000);
    expect(Number(data.difference)).toBeLessThanOrEqual(0.5);
    await expect(page.locator('canvas#frame')).toHaveScreenshot(`${engine}${frame === 37 ? '' : `-${frame}`}.png`, { maxDiffPixelRatio: 0.02 });
  });
}

test('large Studio project stays within performance budgets @performance', async ({ page }, info) => {
  const start = Date.now();
  await page.goto('/studio');
  // The fixture server compiles modules on demand in development.
  await expect(page.getByRole('tab', { name: 'Studio' })).toBeVisible({ timeout: 60_000 });
  const startupMs = Date.now() - start;
  await page.goto('/tests/browser/fixture.html?engine=studio&large=1');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  const metrics = await page.evaluate(async () => {
    const measure = (window as unknown as { measureRenderer: () => Promise<{ p95Ms: number; rafP95Ms: number; exportMs: number; memory?: number }> }).measureRenderer;
    return measure();
  });
  console.log('Large Studio project metrics', JSON.stringify({ startupMs, ...metrics }));
  await info.attach('performance.json', { body: JSON.stringify({ startupMs, ...metrics }, null, 2), contentType: 'application/json' });
  expect(startupMs).toBeLessThan(Number(process.env.QA_STARTUP_MS ?? 60000));
  expect(metrics.p95Ms).toBeLessThan(Number(process.env.QA_FRAME_MS ?? 200));
  expect(metrics.rafP95Ms).toBeLessThan(Number(process.env.QA_RAF_MS ?? 500));
  expect(metrics.exportMs).toBeLessThan(Number(process.env.QA_EXPORT_MS ?? 10000));
  expect(metrics.memory, 'Chrome JS heap measurement must be available').toBeDefined();
  expect(metrics.memory!).toBeLessThan(Number(process.env.QA_HEAP_MB ?? 512) * 1024 * 1024);
});
