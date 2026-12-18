import { test, expect, type Page } from '@playwright/test';
import { openScene, smallCanvas } from './helpers';

async function projects(page: Page, mobile: boolean) {
  if (mobile) await page.getByRole('button', { name: 'Open projects' }).click();
  else await page.getByRole('link', { name: 'Projects' }).click();
  await expect(page.getByRole('button', { name: 'New project' })).toBeVisible();
}

async function studio(page: Page, mobile: boolean) {
  await page.getByRole('tab', { name: 'Studio' }).click();
  await openScene(page, mobile);
  await expect(page.getByRole('button', { name: '+ Shape' })).toBeVisible();
}

test('project editing, media persistence, history, switching and export', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile';
  await page.goto('/library');
  await projects(page, mobile);
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('textbox', { name: 'New project name' }).fill('Workflow fixture');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await smallCanvas(page);
  await studio(page, mobile);
  await page.getByRole('button', { name: '+ Shape' }).click();
  await expect(page.locator('.st-tree-name').filter({ hasText: 'Shape' })).toBeVisible();
  // History groups changes for 450 ms after the last edit.
  await page.waitForTimeout(650);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.st-tree-name').filter({ hasText: 'Shape' })).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  await expect(page.locator('.st-tree-name').filter({ hasText: 'Shape' })).toBeVisible();
  await page.locator('.st-outliner input[type=file]').setInputFiles({
    name: 'fixture.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.getByAltText('fixture.png')).toBeVisible();
  await page.waitForTimeout(900);
  await page.reload();
  await openScene(page, mobile);
  await expect(page.getByAltText('fixture.png')).toBeVisible();
  await expect(page.locator('.st-tree-name').filter({ hasText: 'Shape' })).toBeVisible();
  await projects(page, mobile);
  if (!mobile) await page.locator('.pj-card').filter({ has: page.getByRole('button', { name: 'Duplicate Workflow fixture' }) }).hover();
  await page.getByRole('button', { name: 'Duplicate Workflow fixture' }).click();
  await expect(page.getByRole('button', { name: 'Duplicate Workflow fixture copy' })).toBeVisible();
  await page.locator('.pj-card').filter({ has: page.getByRole('button', { name: 'Duplicate Workflow fixture copy' }) }).locator('.pj-shot').click();
  await studio(page, mobile);
  await expect(page.getByAltText('fixture.png')).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Studio Render Queue & .grey0 Archive' });
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: 'Close export dialog' }).click();
  await expect(dialog).toHaveCount(0);
});

test('mobile Studio inspector and project navigation', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Touch layout only');
  await page.goto('/studio');
  await smallCanvas(page);
  await openScene(page, true);
  await page.getByRole('button', { name: '+ Shape' }).click();
  await page.getByRole('navigation', { name: 'Editor sections' }).getByRole('button', { name: 'Adjust' }).click();
  await expect(page.getByRole('tab', { name: 'Inspector' })).toBeVisible();
  await page.getByRole('tab', { name: 'Effects' }).click();
  await expect(page.getByRole('tab', { name: 'Effects' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Inspector' }).click();
  await expect(page.getByRole('tab', { name: 'Inspector' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Open projects' }).click();
  await expect(page.getByRole('dialog', { name: 'Projects' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to editor' }).click();
  await expect(page.getByRole('dialog', { name: 'Projects' })).toHaveCount(0);
});
