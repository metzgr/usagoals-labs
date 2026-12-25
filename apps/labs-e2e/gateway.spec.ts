import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const mailpit = 'http://127.0.0.1:54324/api/v1';

// Query only this test's recipient. Use fetch outside Playwright so mailbox
// contents aren't captured in test reports or assertion messages.
async function latestMessageId(address: string): Promise<string | undefined> {
  const search = new URL(mailpit + '/search');
  search.searchParams.set('query', 'to:' + address);
  const response = await fetch(search, { redirect: 'error' });
  if (!response.ok) throw new Error('Local Mailpit search failed');
  const inbox = await response.json();
  return inbox.messages[0]?.ID;
}

async function readCode(id: string) {
  const mail = await fetch(mailpit + '/message/' + encodeURIComponent(id), { redirect: 'error' });
  const { HTML } = await mail.json();
  return HTML.match(/<strong>(\d{6,10})<\/strong>/)?.[1] as string | undefined;
}

async function expectLoginLayout(page: Page) {
  const panel = page.locator('[data-login-form-panel]');
  const logo = panel.getByRole('img', { name: 'USA', exact: true });
  const wordmark = panel.locator('form img');
  await expect(logo).toHaveCSS('background-color', 'rgb(12, 10, 9)');
  await expect(logo).toHaveCSS('mask-image', /usa-logo\.svg/);
  await expect(wordmark).toHaveAttribute('alt', '');
  await expect(wordmark).toHaveAttribute('src', '/usa-logo.svg');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/usa-logo.svg');
  await expect(panel.locator('figcaption')).toHaveCount(0);
  const ink = await wordmark.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const context = document.createElement('canvas').getContext('2d')!;
    context.drawImage(img, 0, 0);
    const points = [
      [2, 10], // U stem
      [31, 15], // S spine
      [51, 20], // A crossbar
    ];
    return points.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data));
  });
  expect(ink).toEqual([
    [0x0c, 0x1d, 0xc9, 255],
    [0xef, 0x20, 0x19, 255],
    [0x0a, 0x0d, 0x12, 255],
  ]);
  const mark = await logo.boundingBox();
  const fields = await panel.locator('form').boundingBox();
  if (!mark || !fields) throw new Error('Missing login logo or form');
  expect(mark).toMatchObject({ width: 48, height: 18 });
  expect(mark.x).toBeLessThanOrEqual(fields.x);
  expect(mark.y + mark.height).toBeLessThan(fields.y);
  const large = await wordmark.boundingBox();
  if (!large) throw new Error('Missing large USA logo');
  expect(large.height).toBeGreaterThan(mark.height);
  expect(large.width / large.height).toBeCloseTo(2);
  expect(large.x).toBe(fields.x);
  await expect(panel.getByText('USA Goals', { exact: true })).toHaveCount(0);
  for (const field of await panel.locator('input:visible:not([type="checkbox"])').all()) {
    await expect(field).toHaveCSS('font-size', '14px');
  }
  const art = page.locator('[data-login-art]');
  const image = art.locator('img');
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('alt', '');
  await image.evaluate((img: HTMLImageElement) => img.decode());
  const form = await panel.boundingBox();
  const illustration = await art.boundingBox();
  const card = await art.locator('section').boundingBox();
  if (!form || !illustration || !card) throw new Error('Missing login panel');
  expect(mark.x - form.x).toBe(illustration.x + illustration.width - card.x - card.width);
  expect(mark.y - form.y).toBe(card.y - illustration.y);
  const { width, overflow, split } = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    split: matchMedia('(min-width: 768px)').matches,
  }));
  expect(overflow).toBe(0);
  const panelWidth = split ? width / 2 : width;
  expect(Math.abs(form.width - panelWidth)).toBeLessThanOrEqual(1);
  expect(Math.abs(illustration.width - panelWidth)).toBeLessThanOrEqual(1);
  if (split) {
    expect(Math.abs(illustration.x - form.x - form.width)).toBeLessThanOrEqual(1);
    expect(illustration.y).toBe(form.y);
    expect(illustration.height).toBe(form.height);
  } else {
    const [top, bottom] = [form, illustration].sort((a, b) => a.y - b.y);
    expect(top.y + top.height).toBeLessThanOrEqual(bottom.y + 1);
  }
}

// One local reader per worker. Isolated test runs also start with a fresh signup.
const address = 'labs-' + randomUUID() + '@example.gov';
const password = randomUUID() + 'Aa1!';
let registered = false;

async function submitCredentials(page: Page, code?: string) {
  try {
    if (code) {
      await page.getByLabel('Verification code', { exact: true }).focus();
      await page.keyboard.insertText(code);
    }
    await page.getByLabel(code ? 'New password' : 'Password', { exact: true }).focus();
    await page.keyboard.insertText(password);
    const name = code ? 'Create account' : 'Login';
    const [result] = await Promise.all([
      page.waitForResponse(code ? '**/api/auth/verify' : '**/api/auth/password'),
      page.getByRole('button', { name, exact: true }).click(),
    ]);
    expect(result.request().method()).toBe('POST');
    expect(result.status()).toBe(200);
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  } catch {
    // Keep secrets out of Playwright's failure context.
    await page.close();
    throw new Error('Local reader authentication failed.');
  }
  await expect(page.getByRole('button', { name: 'Team administrator' })).toHaveCount(0);
}

async function createReader(page: Page) {
  const login = page.url();
  await page.getByRole('button', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill(address);
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByLabel('Verification code')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open test inbox' })).toHaveAttribute(
    'href',
    'http://127.0.0.1:54324',
  );
  await expectLoginLayout(page);
  await capture(page, 'verify-empty');
  expect((await page.request.get('/api/agencies')).status()).toBe(401);
  let token: string | undefined;
  await expect
    .poll(async () => {
      const id = await latestMessageId(address);
      token = id && (await readCode(id));
      return Boolean(token);
    })
    .toBe(true);
  await submitCredentials(page, token);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
  expect((await page.request.get('/api/agencies')).status()).toBe(401);
  await page.goto(login);
}

async function signIn(page: Page, remember = false) {
  // Guard against a local gateway configured to use hosted Supabase Auth.
  await expect(page.locator('meta[name="labs-local-inbox"]')).toHaveCount(1);
  await expectLoginLayout(page);
  if (!registered) {
    await createReader(page);
    registered = true;
  }
  await page.getByLabel('Email', { exact: true }).fill(address);
  const checkbox = page.getByRole('checkbox', { name: 'Remember me' });
  await expect(checkbox).not.toBeChecked();
  if (remember) await checkbox.check();
  await submitCredentials(page);
  const cookies = (await page.context().cookies()).filter(({ name }) =>
    /^usagoals-auth(?:\.\d+)?$/.test(name),
  );
  expect(cookies.length).toBeGreaterThan(0);
  for (const { httpOnly, expires } of cookies) {
    expect(httpOnly).toBe(true);
    if (remember) expect(expires).toBeGreaterThan(Date.now() / 1000);
    else expect(expires).toBe(-1);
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
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Login', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use dummy account' })).toBeVisible();
  await capture(page, 'sign-in-desktop');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email', { exact: true }).fill('reader@example.com');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('alert')).toContainText('.gov');
});

test('toggle password visibility and return from signup or recovery', async ({ page }) => {
  await page.goto('/login');
  const email = page.getByLabel('Email', { exact: true });
  const field = page.getByLabel('Password', { exact: true });
  await expect(email).toHaveAttribute('type', 'email');
  await expect(field).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(field).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(field).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Create an account' }).click();
  const back = page.getByRole('button', { name: 'Back to login' });
  await back.click();
  // Exercise the recovery UI without sending mail or changing the reader's password.
  await page.route('**/api/auth/code', (route) => route.fulfill({ json: { ok: true } }));
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await email.fill('reader@example.gov');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByLabel('Verification code')).toBeVisible();
  await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset password' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resend code' })).toBeVisible();
  await page.getByRole('button', { name: 'Change email' }).click();
  await back.click();
  await expect(field).toBeVisible();
});

test('one click opens the local administrator session without a code', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="labs-local-inbox"]')).toHaveCount(1);
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(new URL(request.url()).pathname);
  });
  await page.getByRole('button', { name: 'Use dummy account' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'USA Goals' })).toBeVisible();
  expect(posts).toEqual(['/api/auth/demo']);
  const account = page.getByRole('button', { name: 'Team administrator' });
  const popover = page.getByRole('dialog', { name: 'Team account' });
  await account.click();
  await expect(popover).toContainText('General Services Administration');
  await expect(popover).toContainText('Performance Management');
  await capture(page, 'team-account');
  await page.keyboard.press('Escape');
  await expect(account).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'USA Goals' })).toBeVisible();
  await account.click();
  await expect(popover).toContainText('Performance Management');
  await capture(page, 'team-account-mobile');
  await popover.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('');
  expect((await page.request.get('/api/agencies')).status()).toBe(401);
});

test('create an account, sign back in with Remember me and explore the catalog', async ({
  page,
}) => {
  await page.goto('/');
  await signIn(page, true);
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
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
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
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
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
