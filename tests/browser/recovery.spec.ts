import { test, expect } from '@playwright/test';
import { openScene, smallCanvas } from './helpers';

test('failed autosave preserves edits and a snapshot restores as a new project', async ({ page }) => {
  await page.goto('/studio');
  await smallCanvas(page);
  await openScene(page);
  const snapshot = await page.evaluate(async () => {
    const docsPath = '/src/lib/projectDocuments.ts', recoveryPath = '/src/lib/projectRecovery.ts';
    const projectPath = '/src/store/useProjectStore.ts', persistPath = '/src/lib/studioPersist.ts';
    const [{ captureProjectDocument }, { saveRecovery }, { useProjectStore }, { flushStudioResult }] = await Promise.all([
      import(/* @vite-ignore */ docsPath), import(/* @vite-ignore */ recoveryPath),
      import(/* @vite-ignore */ projectPath), import(/* @vite-ignore */ persistPath),
    ]);
    flushStudioResult();
    const state = useProjectStore.getState();
    const name = state.projects.find((p: { id: string }) => p.id === state.activeId).name;
    await saveRecovery(state.activeId, captureProjectDocument(name));
    return { id: state.activeId, name };
  });
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Object.assign(window, { restoreStorage: () => { Storage.prototype.setItem = original; } });
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('motion-studio-v1:')) throw new DOMException('Storage full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: '+ Shape' }).click();
  await expect(page.getByRole('status', { name: 'Save failed' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.st-tree-name').filter({ hasText: 'Shape' })).toBeVisible();
  await page.evaluate(() => (window as unknown as { restoreStorage: () => void }).restoreStorage());
  const result = await page.evaluate(async () => {
    const path = '/src/lib/studioPersist.ts';
    const { flushStudioResult } = await import(/* @vite-ignore */ path);
    return flushStudioResult();
  });
  expect(result).toBe('saved');
  await expect(page.getByRole('status', { name: 'Save failed' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Projects' }).click();
  const card = page.locator('.pj-card').filter({ has: page.getByRole('button', { name: `Duplicate ${snapshot.name}` }) });
  await card.hover();
  await card.getByRole('button', { name: 'Recovery' }).click();
  const recovery = page.getByRole('region', { name: 'Project recovery' });
  await recovery.getByRole('button', { name: /Restore/ }).click();
  await expect.poll(() => page.evaluate(async () => {
    const path = '/src/store/useProjectStore.ts';
    const { useProjectStore } = await import(/* @vite-ignore */ path);
    const state = useProjectStore.getState();
    return state.projects.find((p: { id: string }) => p.id === state.activeId)?.name;
  })).toBe(`${snapshot.name} (recovered)`);
});
