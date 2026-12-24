import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const mailpit = 'http://127.0.0.1:54324/api/v1';

// Query only this test's recipient. Use fetch outside Playwright so mailbox
// contents aren't captured in test reports or assertion messages.
async function readCode(address: string) {
  const search = new URL(mailpit + '/search');
  search.searchParams.set('query', 'to:' + address);
  const response = await fetch(search, { redirect: 'error' });
  if (!response.ok) throw new Error('Local Mailpit search failed');
  const inbox = await response.json();
  const id = inbox.messages[0]?.ID;
  if (!id) return;
  const mail = await fetch(mailpit + '/message/' + encodeURIComponent(id), { redirect: 'error' });
  const { HTML } = await mail.json();
  return HTML.match(/<strong>(\d{6,10})<\/strong>/)?.[1] as string | undefined;
}

async function signIn(page: Page) {
  const address = 'labs-' + randomUUID() + '@example.gov';
  // Guard against a local gateway configured to use hosted Supabase Auth.
  await expect(page.locator('meta[name="labs-local-inbox"]')).toHaveCount(1);
  await readCode(address);
  await page.getByLabel('Work email').fill(address);
  await page.getByRole('button', { name: 'Send code' }).click();
  const field = page.getByLabel('Verification code');
  await expect(field).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open test inbox' })).toHaveAttribute(
    'href',
    'http://127.0.0.1:54324',
  );
  let token: string | undefined;
  await expect
    .poll(async () => {
      token = await readCode(address);
      return Boolean(token);
    })
    .toBe(true);
  await field.focus();
  try {
    await page.keyboard.insertText(token!);
    const [result] = await Promise.all([
      page.waitForResponse('**/api/auth/verify'),
      page.getByRole('button', { name: 'Sign in' }).click(),
    ]);
    expect(result.status()).toBe(200);
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  } catch {
    // Do not attach the code field in Playwright's failure context.
    await page.close();
    throw new Error('Local verification did not establish a session.');
  }
}

async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: test.info().outputPath(name + '.png'), animations: 'disabled' });
}

test.beforeEach(async ({ page, baseURL }) => {
  // No external auth, analytics or remote app requests.
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  );
});

test('guests cannot read catalog data or request a code for a non-government address', async ({
  page,
  request,
  baseURL,
}) => {
  for (const route of ['/api/agencies', '/api/search/catalog', '/api/documents/1/pdf']) {
    const response = await request.get(route, { maxRedirects: 0 });
    expect(response.status()).toBe(401);
    expect(response.headers()['cache-control']).toContain('no-store');
  }
  const denied = await request.post('/api/auth/code', {
    data: { email: 'reader@example.com' },
    headers: { Origin: baseURL! },
  });
  expect(denied.status()).toBe(403);
  await page.goto('/');
  await expect(page).toHaveURL('/login');
  await expect(page.getByText(/reader@example\.gov/)).toBeVisible();
  await capture(page, 'sign-in-desktop');
  await page.getByLabel('Work email').fill('reader@example.com');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('alert')).toContainText('ending in .gov');
});

test('sign in to Home, explore goals, open a plan and agency profile, then sign out', async ({
  page,
}) => {
  await page.goto('/');
  await signIn(page);
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'USA Goals' })).toBeVisible();
  await capture(page, 'home-desktop');
  await page.getByRole('link', { name: /^Explore/ }).click();
  await expect(page).toHaveURL('/explore');
  const plan = page.getByRole('link', { name: /^Open source plan:/ }).first();
  await expect(plan).toBeVisible();
  await capture(page, 'explore-desktop');
  await page.getByRole('button', { name: /^Goals\b/i }).click();
  const goal = page.getByRole('button', { name: /^Open Goal:/ }).first();
  await goal.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await plan.click();
  await expect(page).toHaveURL(/\/extraction\/\d+/);
  await expect(page.locator('[data-plan-profile-scroll]').first()).toBeVisible();
  await page.goto('/agencies');
  await page.getByPlaceholder('Filter agencies...').fill('OPM');
  await page.getByRole('link', { name: /Office of Personnel Management/ }).click();
  await expect(page.getByRole('heading', { name: /Office of Personnel Management/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Documents' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
  expect((await page.request.get('/api/agencies')).status()).toBe(401);
});

test.describe('Explore with animations enabled', () => {
  test.use({ reducedMotion: 'no-preference', viewport: { width: 2048, height: 1350 } });

  test('filter by an agency bubble on the first visit from Home', async ({ page }) => {
    // Visiting a plan first can load D3 transitions and mask a missing import on Explore.
    await page.goto('/');
    await signIn(page);
    await page.getByRole('link', { name: /^Explore/ }).click();
    await expect(page).toHaveURL('/explore');
    const bubble = page.getByRole('button', { name: /^Filter catalog by / }).first();
    await expect(bubble).toBeVisible();
    const agency = await bubble.getAttribute('data-agency-id');
    await bubble.click();
    const filtered = '/explore?agency=' + agency;
    const plan = page.getByRole('link', { name: /^Open source plan:/ }).first();
    await expect(page).toHaveURL(filtered);
    await expect(plan).toBeVisible();
    await page.reload();
    await expect(bubble).toBeVisible();
    await expect(plan).toBeVisible();
    await expect(page).toHaveURL(filtered);
  });
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('preserve the search and fragment on sign-in and on session expiry', async ({ page }) => {
    const destination = '/explore?type=goals#results';
    await page.goto(destination);
    await expect(page.getByLabel('Work email')).toBeVisible();
    await capture(page, 'sign-in-mobile');
    await signIn(page);
    await expect(page).toHaveURL(destination);
    await expect(page.getByRole('button', { name: /^Open Goal:/ }).first()).toBeVisible();
    await capture(page, 'explore-mobile');
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByRole('heading', { name: 'USA Goals' })).toBeVisible();
    await capture(page, 'home-mobile');
    await page.goto(destination);
    await expect(page.getByRole('button', { name: /^Open Goal:/ }).first()).toBeVisible();
    await page.context().clearCookies();
    await page.getByPlaceholder('Search the Great Experiment at work').fill('health');
    await expect(page.getByLabel('Work email')).toBeVisible();
    const login = new URL(page.url());
    expect(login.pathname).toBe('/login');
    expect(login.searchParams.get('next')).toBe('/explore?type=goals&q=health#results');
  });
});

test('published themes, PMA dashboard, reference and agency press coverage', async ({ page }) => {
  await page.goto('/explore/themes/education');
  await signIn(page);
  await expect(page.getByRole('heading', { name: /^education$/i })).toBeVisible();
  await page.goto('/pma-matches');
  await expect(page.getByRole('heading', { name: 'Agencies' })).toBeVisible();
  await page.goto('/api');
  await expect(page.getByRole('heading', { name: 'U.S. Strategy Data API' })).toBeVisible();
  await page.goto('/explore/press-releases');
  const dol = page.locator('a[href="/explore/press-releases/dol"]');
  await expect(dol).toContainText('19 matches');
  await dol.click();
  await expect(page.getByPlaceholder('Search press releases', { exact: true })).toBeVisible();
  await page.goto('/extraction/1632');
  await expect(page.getByText('A verified PDF is unavailable for this edition.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});
