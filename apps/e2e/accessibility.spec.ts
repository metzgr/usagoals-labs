import { test, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

test('main screens pass automated accessibility checks', async ({ page }) => {
  async function check(route: string, heading: string) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
        route,
      )
      .toEqual([]);
  }
  await check('/', 'Federal goals. Your feed.');
  await check('/explore', 'Explore');
  await check('/explore?detail=topic-technology', 'Technology & AI');
  await check('/auth/sign-up', 'Create an account');
  await page.getByText('Open sample feed').click();
  await page.waitForURL('**/home');
  await check('/onboarding', 'What interests you?');
  await check('/home', 'For You');
  await check('/home/settings', 'Profile');
});
