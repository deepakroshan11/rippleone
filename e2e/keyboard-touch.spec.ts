import { expect, test, type Page } from '@playwright/test';

const inDialog = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));

test.describe('keyboard', () => {
  test.skip(({ isMobile }) => !!isMobile, 'keyboard checks run on desktop');

  test('keyboard focus is visible', async ({ page }) => {
    await page.goto('/templates');
    await page.waitForTimeout(800);
    await page.keyboard.press('Tab');
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle);
    expect(outline).not.toBe('none');
  });

  for (const [name, open] of [['Export', /^Export$/], ['Import', /^Import Figma/]] as const) {
    test(`${name} dialog: focus moves in, Tab stays in, Esc closes and returns focus`, async ({ page }) => {
      await page.goto('/editor/template/after-hours');
      const opener = page.getByRole('button', { name: open }).first();
      await opener.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name });
      await expect(dialog).toBeVisible();
      expect(await inDialog(page)).toBe(true);
      for (let i = 0; i < 25; i++) await page.keyboard.press('Tab');
      expect(await inDialog(page)).toBe(true);
      for (let i = 0; i < 25; i++) await page.keyboard.press('Shift+Tab');
      expect(await inDialog(page)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
    });
  }

  test('Space and Delete inside a dialog do not control the editor behind it', async ({ page }) => {
    await page.goto('/editor/template/after-hours');
    const layers = await page.locator('.st-tl-body [class*="row"], .st-tl-body .st-track').count();
    const before = await page.locator('.st-transport').innerText();
    await page.getByRole('button', { name: /^Export$/ }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('button', { name: /^Project file/ }).focus();
    await page.keyboard.press('Space');
    await expect(dialog.getByRole('button', { name: /^Project file/ })).toHaveClass(/\bon\b/);
    await page.keyboard.press('Delete');
    await page.waitForTimeout(400);
    expect(await page.locator('.st-transport').innerText()).toBe(before); // playback did not start
    expect(await page.locator('.st-tl-body [class*="row"], .st-tl-body .st-track').count()).toBe(layers);
  });

  test('full-screen template preview traps focus and Esc returns to the card', async ({ page }) => {
    await page.goto('/templates');
    const btn = page.getByRole('button', { name: /full screen/ }).first();
    await btn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.fsp')).toBeVisible();
    for (let i = 0; i < 10; i++) await page.keyboard.press('Tab');
    expect(await inDialog(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.fsp')).toHaveCount(0);
    await expect(btn).toBeFocused();
  });
});

test.describe('phone layout and touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch checks run on the phone project');

  for (const path of ['/', '/templates', '/templates/after-hours', '/dashboard', '/privacy', '/editor/template/after-hours']) {
    test(`no sideways scrolling on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForTimeout(1500);
      const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      expect(scroll).toBeLessThanOrEqual(width);
    });
  }

  test('editor bottom tabs and play respond to taps', async ({ page }) => {
    // The Next.js dev-mode badge sits over the first tab; it does not exist in production.
    await page.addInitScript(() => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none!important}'; document.head.append(s); }); });
    await page.goto('/editor/template/after-hours');
    for (const tab of ['Layers', 'Design', 'AI', 'Timeline']) {
      const t = page.locator('.st-mtabs button', { hasText: tab });
      await t.tap();
      await expect(t).toHaveClass(/\bon\b/);
    }
    const time = page.locator('.st-transport');
    const before = await time.innerText();
    await page.getByTitle(/Play \/ pause/).tap();
    await page.waitForTimeout(700);
    expect(await time.innerText()).not.toBe(before);
  });
});
