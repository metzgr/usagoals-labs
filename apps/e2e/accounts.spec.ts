import { expect, test, type Page } from '@playwright/test';

async function register(page: Page, name: string, email: string, agency = '') {
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Work email').fill(email);
  await page.getByPlaceholder('Search by name or abbreviation').fill(agency);
  await page.getByRole('button', { name: 'Continue to interests' }).click();
}

async function openProfile(page: Page) {
  await page
    .getByRole('banner')
    .getByRole('link', { name: /profile/i })
    .click();
  await expect(page.getByRole('heading', { name: 'Profile', level: 1 })).toBeVisible();
}

async function signOut(page: Page) {
  await openProfile(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('banner').getByRole('link', { name: /profile/i })).toHaveCount(0);
}

test('signup personalizes the feed and a profile change preserves existing follows', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Create an account', exact: true }).click();
  await register(page, 'Casey', 'casey@example.org', 'GSA');

  const gsa = page.getByRole('button', { name: /General Services Administration/i });
  const workforce = page.getByRole('button', { name: 'Federal workforce' });
  await expect(gsa).toHaveAttribute('aria-pressed', 'true');
  await workforce.click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: /GSA Digital Services Strategy/i }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Review your follows' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove GSA Digital Services Strategy' }).click();
  await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'View my feed' }).click();
  await expect(page.getByRole('heading', { name: 'For You', level: 1 })).toBeVisible();
  await expect(page.getByText('A shared form replaces three rounds of data entry')).toBeVisible();
  await expect(page.getByText('Hiring teams cut a week from offer reviews')).toBeVisible();

  await openProfile(page);
  await page.getByLabel('Display name').fill('Casey Lee');
  const agency = page.getByPlaceholder('Search by name or abbreviation');
  await agency.fill('OPM');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved on this browser.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Display name')).toHaveValue('Casey Lee');
  await expect(agency).toHaveValue('Office of Personnel Management (OPM)');
  await page.getByRole('link', { name: 'Edit interests' }).click();
  await expect(
    page.getByRole('button', { name: /Office of Personnel Management/i }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(gsa).toHaveAttribute('aria-pressed', 'true');
  await expect(workforce).toHaveAttribute('aria-pressed', 'true');
});

test('duplicate addresses are rejected and profiles can be switched independently', async ({
  page,
}) => {
  await page.goto('/auth/sign-up');
  await register(page, 'Riley', 'riley@example.org', 'VA');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'For You', level: 1 })).toBeVisible();
  await signOut(page);

  await page.goto('/auth/sign-up');
  await register(page, 'Morgan', 'RILEY@example.org');
  await expect(page.getByRole('alert').filter({ hasText: 'already has a profile' })).toBeVisible();
  await register(page, 'Morgan', 'morgan@example.org');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'For You', level: 1 })).toBeVisible();
  await signOut(page);

  await page.goto('/auth/sign-in');
  await expect(page.getByRole('button', { name: /morgan@example.org/ })).toBeVisible();
  await page.getByRole('button', { name: /riley@example.org/ }).click();
  await expect(page.getByRole('heading', { name: 'For You', level: 1 })).toBeVisible();
  await openProfile(page);
  await expect(page.getByLabel('Work email')).toHaveValue('riley@example.org');
  await page.getByRole('link', { name: 'Edit interests' }).click();
  await expect(
    page.getByRole('button', { name: /Department of Veterans Affairs/i }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('0 selected', { exact: true })).toBeVisible();
});

test('a signed-out Following visit returns there after signup and onboarding', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Following' })
    .click();
  await register(page, 'Taylor', 'taylor@example.org');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'Following', level: 1 })).toBeVisible();
});

test('blocked browser storage allows a temporary profile and warns before reload', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key.startsWith('usagoals:')) throw new DOMException('Storage blocked', 'SecurityError');
      return read.call(this, key);
    };
  });
  await page.goto('/auth/sign-up');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Browser storage is unavailable' }),
  ).toBeVisible();
  await register(page, 'Jo', 'jo@example.org');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'For You', level: 1 })).toBeVisible();
  await openProfile(page);
  await expect(page.getByLabel('Display name')).toHaveValue('Jo');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
});
