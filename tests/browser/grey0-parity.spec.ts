import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

test('measures legacy to Grey0 pixel parity across eight choreography templates', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tests/browser/grey0-parity.html');
  await page.waitForFunction(() => Boolean(window.grey0ParityResults || window.grey0ParityError), { timeout: 180_000 });
  const result = await page.evaluate(() => ({ results: window.grey0ParityResults, error: window.grey0ParityError }));
  expect(result.error).toBeUndefined();
  expect(result.results).toHaveLength(8);
  expect(result.results?.every((sample) => Number.isFinite(sample.mae) && Number.isFinite(sample.ssim))).toBe(true);
  console.table(result.results);
  const images = await page.evaluate(() => window.grey0ParityImages);
  if (images) {
    writeFileSync(join(process.cwd(), 'test-results', 'grey0-parity-legacy.png'), Buffer.from(images[0].split(',')[1], 'base64'));
    writeFileSync(join(process.cwd(), 'test-results', 'grey0-parity-engine.png'), Buffer.from(images[1].split(',')[1], 'base64'));
  }
  expect(errors).toEqual([]);
});
