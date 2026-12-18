import { test, expect } from '@playwright/test';
import { smallCanvas } from './helpers';

test('Studio queues and downloads a PNG, then closes a running render', async ({ page }) => {
  await page.goto('/library');
  await smallCanvas(page);
  await page.getByRole('tab', { name: 'Studio' }).click();
  // Use a simple composition so the test measures the export flow consistently.
  await page.evaluate(async () => {
    const storePath = '/src/store/useStudioStore.ts';
    const defaultsPath = '/src/lib/studio/defaults.ts';
    const { useStudioStore } = await import(/* @vite-ignore */ storePath);
    const { createStudioComposition, createStudioLayer } = await import(/* @vite-ignore */ defaultsPath);
    const comp = createStudioComposition('Export fixture');
    comp.shots[0].layers = [createStudioLayer('shape', 'Shape')];
    useStudioStore.getState().loadComposition(comp);
  });
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Studio Render Queue & .grey0 Archive' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Export format' }).click();
  await page.getByRole('option', { name: 'PNG Poster Frame' }).click();
  await dialog.getByRole('button', { name: /9:16/ }).click();
  await dialog.getByRole('button', { name: '+ Queue (1)' }).click();
  await dialog.getByRole('button', { name: 'Start Render Queue' }).click();
  const save = dialog.getByRole('link', { name: 'Save' });
  await expect(save).toBeVisible({ timeout: 45_000 });
  const downloadPromise = page.waitForEvent('download');
  await save.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.png$/i);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const png = Buffer.concat(chunks);
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  await dialog.getByRole('button', { name: 'Clear Queue' }).click();
  await dialog.getByRole('button', { name: 'Export format' }).click();
  await page.getByRole('option', { name: 'WebM Video (VP9)' }).click();
  await dialog.getByRole('button', { name: '+ Queue (1)' }).click();
  await dialog.getByRole('button', { name: 'Start Render Queue' }).click();
  await expect(dialog.getByRole('button', { name: 'Rendering…' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Start Render Queue' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Close export dialog' }).click();
});
