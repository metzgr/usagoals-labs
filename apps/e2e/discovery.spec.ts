import { expect, test } from '@playwright/test';

test('follow a specific objective before registration and keep it after unfollowing its agency', async ({
  page,
}) => {
  await page.goto('/explore');
  await page.getByRole('searchbox', { name: 'Search catalog' }).fill('gsa forms');
  await page.getByRole('button', { name: /^Objectives/ }).click();
  const title = 'Cut repeat questions on federal forms';
  await page.getByRole('button', { name: title, exact: true }).click();
  await expect(page).toHaveURL(/q=gsa\+forms.*type=objective.*detail=objective-gsa-forms/);
  await page.reload();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: title })).toBeVisible();
  await dialog.getByRole('link', { name: 'Follow ' + title }).click();
  await page.getByLabel('Display name').fill('Taylor');
  await page.getByLabel('Work email').fill('taylor@example.org');
  await page.getByPlaceholder('Search by name or abbreviation').fill('GSA');
  await page.getByRole('button', { name: 'Continue to interests' }).click();
  await expect(page.getByText('2 selected')).toBeVisible();
  for (let i = 0; i < 2; i++)
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'View my feed' }).click();
  const story = page.getByRole('article').filter({ hasText: 'A shorter application saves' });
  await expect(story).toHaveCount(1);
  await expect(story.locator('.story-bottom')).toContainText('GSA');
  await expect(story.locator('.story-bottom')).toContainText(title);
  await story.getByRole('button', { name: 'View source' }).click();
  await expect(dialog).toContainText('Application pilot report');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await page.getByRole('link', { name: 'Manage following' }).click();
  await expect(page.getByRole('heading', { name: 'Following', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Unfollow General Services Administration' }).click();
  await page.getByRole('link', { name: 'For You' }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(story.locator('.story-bottom')).not.toContainText('GSA');
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  await page.getByRole('link', { name: 'Manage following' }).click();
  await expect(page.getByRole('heading', { name: 'Following', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Unfollow ' + title }).click();
  await expect(page.getByText('You aren’t following anything yet')).toBeVisible();
  await page.getByRole('link', { name: 'For You' }).click();
  await expect(page.getByRole('heading', { name: 'Build your feed' })).toBeVisible();
});

test('mobile Explore supports filtering, keyboard details, all five follow types and empty results', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/auth/sign-up');
  await page.getByRole('button', { name: 'Open sample feed' }).click();
  await page.getByRole('heading', { name: 'For You', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Explore', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search catalog' }).fill('missing agency abc');
  await expect(page.getByText('No matches found')).toBeVisible();
  await page.getByText('Clear filters and search').click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await page.getByLabel('Filter by agency').selectOption('agency-opm');
  await page.getByLabel('Filter by topic').selectOption('topic-workforce');
  await expect(page).not.toHaveURL(/page=2/);
  for (const type of ['Agencies', 'Topics', 'Strategies', 'Goals', 'Objectives']) {
    const tab = page.getByRole('button', { name: new RegExp('^' + type) });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    const card = page.getByRole('article').first();
    const title = card.getByRole('heading').getByRole('button');
    await title.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();
    const follow = card.locator('.follow');
    const selected = await follow.getAttribute('aria-pressed');
    await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', selected === 'true' ? 'false' : 'true');
  }
  await page.getByRole('link', { name: 'Following', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Following');
  await expect(page.getByRole('article')).toHaveCount(7);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
});

test('feed impression is counted once per visible item and visit in the development inspector', async ({
  page,
}) => {
  test.skip(
    !!process.env.PLAYWRIGHT_BASE_URL,
    'The inspector runs only on the local development server',
  );
  await page.goto('/auth/sign-in');
  await page.getByText('Open sample feed').click();
  const first = page.getByRole('article').first();
  await first.scrollIntoViewIfNeeded();
  const impressions = () =>
    page.evaluate(
      () =>
        Reflect.get(window, '__usaGoalsEvents')?.filter(
          (e: { name: string; payload: { position: number } }) =>
            e.name === 'feed_item_impression' && e.payload.position === 1,
        ).length,
    );
  await expect.poll(impressions).toBe(1);
  await first.getByRole('button', { name: 'View source' }).click();
  await page.getByRole('button', { name: 'Close details' }).click();
  await page.getByRole('button', { name: 'Show more updates' }).click();
  await first.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  expect(await impressions()).toBe(1);
});
