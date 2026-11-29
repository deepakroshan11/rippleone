import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES = ['/', '/templates', '/templates/after-hours', '/dashboard', '/privacy', '/editor/template/after-hours', '/templates/not-a-real-template'];

for (const path of PAGES) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForTimeout(2500); // let the launch splash and first animations settle
    // Template previews are artwork (each splash's own colours, animated and scaled down), not interface text,
    // so the audit skips what is drawn inside the preview frames and checks everything around them.
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .exclude('.phone-splash-frame > *').exclude('.st-canvas').analyze();
    const serious = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
    const summary = serious.map(v => `${v.id} (${v.impact}): ${v.help} — ${v.nodes.length} node(s): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    expect(summary, summary.join('\n')).toEqual([]);
  });
}
