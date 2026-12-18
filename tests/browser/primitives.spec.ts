import { test, expect } from '@playwright/test';

test('shared control primitives support editing and keyboard navigation', async ({ page }) => {
  await page.goto('/tests/browser/primitives.html');
  const control = (name: string) => page.getByTestId(`control-${name}`);
  const value = async (key: string) => JSON.parse((await page.getByTestId('values').textContent())!)[key];
  const slider = control('slider').getByRole('slider');
  await slider.focus(); await page.keyboard.press('End');
  await expect(slider).toHaveAttribute('aria-valuenow', '100');
  await control('slider').getByRole('button', { name: /Edit Amount exact value/ }).click();
  await page.getByRole('spinbutton', { name: 'Amount exact value' }).fill('25');
  await page.keyboard.press('Enter');
  await expect.poll(() => value('slider')).toBe(25);
  await control('toggle').getByRole('button', { name: 'on' }).click();
  await expect.poll(() => value('toggle')).toBe(true);
  await control('pills').getByRole('button', { name: 'two' }).click();
  await expect.poll(() => value('pills')).toBe('two');
  const dropdown = control('select').getByRole('button', { name: 'Preset' });
  await dropdown.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox', { name: 'Preset' })).toBeVisible();
  await page.keyboard.press('Escape'); await expect(dropdown).toBeFocused();
  await dropdown.click(); await page.getByRole('option', { name: 'Beta' }).click();
  await expect.poll(() => value('select')).toBe('Beta');
  await control('direction').getByTitle('Top Right').click();
  await expect.poll(() => value('direction')).toBe('top right');
  const pad = control('xypad').getByRole('group');
  await pad.focus(); await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await value('xypad')).x).toBeGreaterThan(0);
  await control('color').getByRole('textbox').fill('#123456');
  await expect.poll(() => value('color')).toBe('#123456');
  await control('color').getByRole('button', { name: 'Pick colour' }).click();
  await page.keyboard.press('Escape');
  await control('text').getByRole('textbox').fill('Updated');
  await expect.poll(() => value('text')).toBe('Updated');
  await control('upload').locator('input[type=file]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from('test') });
  await expect.poll(() => value('upload')).toMatch(/^blob:/);
  await control('cameraCustom').getByRole('button', { name: 'on' }).click();
  await expect(control('cameraCustom').getByRole('button', { name: 'Reset' })).toBeVisible();
});

test('shared control appearance @visual', async ({ page }) => {
  await page.goto('/tests/browser/primitives.html');
  await expect(page.getByRole('slider', { name: 'Amount' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('main')).toHaveScreenshot('control-primitives.png', { maxDiffPixelRatio: 0.02 });
});
