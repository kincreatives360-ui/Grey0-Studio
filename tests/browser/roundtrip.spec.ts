import { test, expect } from '@playwright/test';
import { openScene, smallCanvas } from './helpers';

test('project archive round trips Studio edits and uploaded media', async ({ page }) => {
  await page.goto('/studio');
  await smallCanvas(page);
  await openScene(page);
  await page.getByRole('button', { name: '+ Shape' }).click();
  await page.locator('.st-outliner input[type=file]').setInputFiles({
    name: 'roundtrip.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.getByAltText('roundtrip.png')).toBeVisible();
  const capture = () => page.evaluate(async () => {
    const documentsPath = '/src/lib/projectDocuments.ts';
    const projectsPath = '/src/store/useProjectStore.ts';
    const persistPath = '/src/lib/studioPersist.ts';
    const dbPath = '/src/lib/assetDb.ts';
    const [{ captureProjectDocument }, { useProjectStore }, { flushStudioResult }, { idbGet }] = await Promise.all([
      import(/* @vite-ignore */ documentsPath), import(/* @vite-ignore */ projectsPath),
      import(/* @vite-ignore */ persistPath), import(/* @vite-ignore */ dbPath),
    ]);
    flushStudioResult();
    const projects = useProjectStore.getState();
    const name = projects.projects.find((p: { id: string }) => p.id === projects.activeId).name;
    const doc = captureProjectDocument(name);
    const asset = doc.scene.assets.find((a: { name: string }) => a.name === 'roundtrip.png');
    const blob = asset?.blobId ? await idbGet(asset.blobId) : undefined;
    return { activeId: projects.activeId, name, studio: doc.studio, bytes: blob ? Array.from(new Uint8Array(await blob.arrayBuffer())) : null };
  });
  const before = await capture();
  expect(before.bytes?.length).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Projects' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export project' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.grey0$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const archive = Buffer.concat(chunks);
  expect(JSON.parse(archive.toString()).format).toBe('grey0-project');

  const input = page.locator('.pj-tools input[type=file]');
  await input.setInputFiles({ name: 'invalid.grey0', mimeType: 'application/json', buffer: Buffer.from('{"version":0}') });
  await expect(page.getByRole('status').filter({ hasText: 'Unsupported project bundle' })).toBeVisible();
  await input.setInputFiles({ name: 'roundtrip.grey0', mimeType: 'application/json', buffer: archive });
  await expect.poll(async () => (await capture()).activeId).not.toBe(before.activeId);
  const after = await capture();
  expect(after.name).toBe(before.name);
  expect(after.studio).toEqual(before.studio);
  expect(after.bytes).toEqual(before.bytes);
});
