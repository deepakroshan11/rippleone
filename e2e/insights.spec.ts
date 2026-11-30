import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// The private page needs ADMIN_PATH and ADMIN_PASSWORD, which live only in .env.local (never in the code).
// Without them these tests are skipped.
const env: Record<string, string> = existsSync('.env.local')
  ? Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/)
    .map(l => l.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/)).filter((m): m is RegExpMatchArray => !!m).map(m => [m[1], m[2].trim()]))
  : {};
const ADMIN = `/insights/${env.ADMIN_PATH}`;
test.skip(!env.ADMIN_PATH || !env.ADMIN_PASSWORD, 'ADMIN_PATH / ADMIN_PASSWORD not set in .env.local');

async function audit(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
  return serious.map(v => `${v.id}: ${v.help} — ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
}

test('any other /insights address is a normal 404', async ({ page }) => {
  const res = await page.goto('/insights/guessing-the-address');
  expect(res?.status()).toBe(404);
});

test('the private page shows only a lock screen until the password is entered', async ({ page }) => {
  await page.goto(ADMIN);
  await expect(page.getByRole('heading', { name: 'Private insights' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByText('Live activity')).toHaveCount(0);
  const issues = await audit(page);
  expect(issues, issues.join('\n')).toEqual([]);
});

test('after logging in the dashboard is accessible, and logging out locks it again', async ({ page }) => {
  await page.goto(ADMIN);
  await page.getByPlaceholder('Password').fill(env.ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('heading', { name: /Live activity/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Time range' })).toBeVisible();
  const issues = await audit(page);
  expect(issues, issues.join('\n')).toEqual([]);

  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.getByRole('heading', { name: 'Visits today, by hour' })).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Private insights' })).toBeVisible();
  await expect(page.getByText('Live activity')).toHaveCount(0);
});
