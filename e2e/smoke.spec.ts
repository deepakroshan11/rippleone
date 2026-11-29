import { expect, test, type Page } from '@playwright/test';
import { LIBRARY_BY_SLUG } from '@/lib/templates/splash-library';
import { templateProject } from '@/lib/templates/template-project';

const findTemplate = async (page: Page, query: string) => {
  await page.goto('/templates');
  await page.getByLabel('Search templates').fill(query);
};

test('template search finds a template by the brand name on its card', async ({ page }) => {
  await findTemplate(page, 'Nocturne');
  await expect(page.locator('.tcard')).not.toHaveCount(0);
  await expect(page.getByText(/No templates match/i)).toHaveCount(0);
  await page.getByLabel('Search templates').fill('zzzz-nothing');
  await expect(page.locator('.tcard')).toHaveCount(0);
});

test('template → editor → save → restore from Projects', async ({ page }) => {
  await findTemplate(page, 'Nocturne');
  // Wait for the filtered result, then open that card (clicking too early can hit a card that is about to be filtered out).
  const card = page.locator('.tcard').filter({ hasText: 'After Hours' });
  await expect(card).toHaveCount(1);
  await card.locator('.phone-splash-frame').click();
  await expect(page).toHaveURL(/\/editor\/template\/after-hours/);

  await page.locator('button[title^="Save"]').click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved in this browser' })).toBeVisible();

  await page.goto('/dashboard');
  await expect(page.getByText('No projects yet')).toHaveCount(0);
  await page.locator('.phone-splash-frame').first().click();
  await expect(page).toHaveURL(/saved=/);
  await expect(page.locator('button[title^="Save"]')).toBeVisible();
});

test('exports download: project file and React (server) and PNG (browser)', async ({ page }) => {
  await page.goto('/editor/template/after-hours');
  const dialog = page.getByRole('dialog', { name: 'Export' });

  // The dialog closes after each successful export, so open it again for every format.
  for (const [option, ext] of [['Project file', '.json'], ['React component', '.tsx'], ['PNG frame', '.png']] as const) {
    await page.getByRole('button', { name: /^Export$/ }).first().click();
    await dialog.getByRole('button', { name: new RegExp('^' + option) }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Export$/ }).click()]);
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\${ext}$`));
    expect((await download.path()) ? true : false).toBe(true);
  }
});

test('video export renders and downloads a playable file', async ({ page }) => {
  test.setTimeout(180_000); // headless Firefox encodes in software: about a minute for a 1080p splash
  await page.goto('/editor/template/after-hours');
  await page.getByRole('button', { name: /^Export$/ }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  const video = dialog.getByRole('button', { name: /^Video/ });
  test.skip(await video.isDisabled(), 'this browser cannot record video (no MediaRecorder support)');
  await video.click();
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 160_000 }), dialog.getByRole('button', { name: 'Render video' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.(webm|mp4)$/);
  const path = await download.path();
  const { statSync } = await import('node:fs');
  expect(statSync(path).size).toBeGreaterThan(20_000);
});

test('home brief → "Opening your editor" → designing progress → design arrives (AI mocked)', async ({ page }) => {
  const t = LIBRARY_BY_SLUG['after-hours'];
  await page.route('**/api/ai/chat', r => r.fulfill({ json: { reply: 'Great, building it now.', action: 'build', brief: 'Food delivery app called Bitebox' } }));
  await page.route('**/api/ai/generate', async r => {
    await new Promise(res => setTimeout(res, 1500));
    await r.fulfill({ json: { spec: t.spec, project: templateProject(t), explanation: 'Mock design ready.' } });
  });

  await page.goto('/');
  // Wait for the launch splash to finish: Enter/Space/Esc skip it, so typing earlier would only skip the splash.
  await expect(page.locator('html')).toHaveAttribute('data-launch', 'off', { timeout: 20_000 });
  // The "Opening your editor…" message can be brief, so record whether it ever appeared.
  await page.evaluate(() => {
    new MutationObserver(() => { if (document.querySelector('.ah-opening')) (window as unknown as { __opening: boolean }).__opening = true; })
      .observe(document.body, { childList: true, subtree: true });
  });
  await page.locator('textarea').fill('Create a splash screen for my food delivery app, Bitebox');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/editor\/new\?prompt=/);
  expect(await page.evaluate(() => (window as unknown as { __opening?: boolean }).__opening)).toBe(true);
  await expect(page.getByText('Designing your splash…')).toBeVisible();
  await expect(page.getByText('Designing your splash…')).toBeHidden();
  await expect(page.getByText('Mock design ready.')).toBeAttached();
});

test('unknown pages show the branded 404 with a way back', async ({ page }) => {
  const res = await page.goto('/templates/not-a-real-template');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'This page slipped away' })).toBeVisible();
  await page.getByRole('link', { name: 'Browse templates' }).click();
  await expect(page).toHaveURL(/\/templates$/);
});
