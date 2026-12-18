import type { Page } from '@playwright/test';

// Keep acceptance runs inexpensive on software-rendered CI machines. The
// editor still uses its real renderers and the UI exercises the actual actions.
export async function smallCanvas(page: Page) {
  await page.evaluate(async () => {
    const path = '/src/store/useSceneStore.ts';
    const { useSceneStore } = await import(/* @vite-ignore */ path);
    const scene = useSceneStore.getState();
    scene.setCustomDims(360, 480);
    scene.setPlaying(false);
  });
}

export async function openScene(page: Page, mobile = false) {
  if (mobile && await page.locator('.mobile-panel-is-open').count() && await page.getByRole('button', { name: '+ Shape' }).count()) return;
  if (mobile) await page.getByRole('button', { name: 'Templates' }).click();
  else await page.getByTitle('Open Scene & Canvas Panel').click();
}
