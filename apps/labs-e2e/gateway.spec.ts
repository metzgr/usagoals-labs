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
  // Headless Chrome hides scrollbar tracks even when the page forces one.
  await expect(page.locator('body')).toHaveCSS('overflow-y', 'auto');
  const panel = page.locator('[data-login-form-panel]');
  const cornerLogo = panel.getByRole('img', { name: 'USA', exact: true });
  await expect(panel.getByRole('img')).toHaveCount(1);
  await expect(cornerLogo).toHaveCSS('background-color', 'rgb(12, 10, 9)');
  await expect(cornerLogo).not.toHaveCSS('mask-image', 'none');
  const wordmark = panel.locator('form').getByText('USA Goals', { exact: true });
  await expect(wordmark).toHaveCSS('text-transform', 'uppercase');
  await expect(wordmark).toHaveCSS('font-family', /^Manuka,/);
  await expect(wordmark).toHaveCSS('font-weight', '700');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('700 144px Manuka'))).toBe(true);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/usa-logo.svg');
  await expect(panel.locator('figcaption')).toHaveCount(0);
  const fields = await panel.locator('form').boundingBox();
  const logo = await cornerLogo.boundingBox();
  const title = await wordmark.boundingBox();
  if (!logo || !fields || !title) {
    throw new Error('Missing login branding or form');
  }
  expect(logo.width / logo.height).toBeCloseTo(61.5 / 24.164);
  expect(logo.width).toBeLessThanOrEqual(48);
  expect(logo.x).toBe(24);
  expect(logo.y + logo.height).toBeLessThan(fields.y);
  expect(title.x).toBe(fields.x);
  expect(title.y).toBe(fields.y);
  for (const field of await panel.locator('input:visible:not([type="checkbox"])').all()) {
    await expect(field).toHaveCSS('font-size', '14px');
  }
  const art = page.locator('[data-login-art]');
  await expect(art).toHaveCSS('border-radius', '0px');
  const image = art.locator('img');
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('alt', '');
  await image.evaluate((img: HTMLImageElement) => img.decode());
  const form = await panel.boundingBox();
  const illustration = await art.boundingBox();
  const banner = await page.getByLabel('Prototype notice').boundingBox();
  if (!form || !illustration || !banner) throw new Error('Missing login panel or banner');
  const { width, height, overflow, split, viewport } = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.scrollHeight,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    split: matchMedia('(min-width: 768px)').matches,
    viewport: { width: window.innerWidth, height: window.innerHeight },
  }));
  expect(overflow).toBe(0);
  if (height <= viewport.height) expect(width).toBe(viewport.width);
  expect(banner.x + banner.width).toBe(width);
  expect(form.x).toBe(0);
  expect(form.y).toBe(banner.y + banner.height);
  expect(logo.y - form.y).toBe(logo.x);
  expect(illustration.x + illustration.width).toBe(width);
  expect(Math.abs(illustration.y + illustration.height - height)).toBeLessThanOrEqual(1);
  const panelWidth = split ? width / 2 : width;
  expect(Math.abs(form.width - panelWidth)).toBeLessThanOrEqual(1);
  expect(Math.abs(illustration.width - panelWidth)).toBeLessThanOrEqual(1);
  if (split) {
    expect(Math.abs(illustration.x - form.x - form.width)).toBeLessThanOrEqual(1);
    expect(illustration.y).toBe(form.y);
    expect(illustration.height).toBe(form.height);
  } else {
    expect(illustration.y).toBe(form.y + form.height);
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
    const name = code ? 'Create account' : 'Log in';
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
  const login = new URL(page.url());
  login.searchParams.set('reader', '1');
  await page.goto(login.href);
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
  const labs = page.getByRole('heading', { name: 'Labs', exact: true });
  await expect(labs).toBeVisible();
  const eagle = labs.locator('img');
  await expect(eagle).toHaveAttribute('src', '/artwork/wildlife_eagle_small_i01.png');
  await expect(eagle).toHaveAttribute('alt', '');
  await eagle.evaluate((img: HTMLImageElement) => img.decode());
  await expect(page.locator('.login-wordmark')).toHaveCSS('text-align', 'center');
  const offset = await labs.evaluate((heading) => {
    const range = document.createRange();
    range.selectNodeContents(heading.lastChild!);
    const text = range.getBoundingClientRect();
    const header = heading.parentElement!.getBoundingClientRect();
    return text.left + text.width / 2 - (header.left + header.width / 2);
  });
  expect(Math.abs(offset)).toBeLessThan(1);
  await expect(page.locator('label[for="email"]')).not.toHaveCSS('text-align', 'center');
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use dummy account' })).toHaveCount(0);
  await expectLoginLayout(page);
  await expect(page.getByRole('img', { name: 'USA', exact: true })).toHaveCSS('width', '48px');
  await expect(page.getByText('USA Goals', { exact: true })).toHaveCSS('font-size', '144px');
  await capture(page, 'sign-in-desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await expectLoginLayout(page);
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email', { exact: true }).fill('reader@example.com');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('alert')).toContainText('.gov');
});

test('the log in form stays centered and fits short screens without jumping', async ({ page }) => {
  await page.goto('/login');
  const panel = page.locator('[data-login-form-panel]');
  const form = panel.locator('form');
  await expect(form).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.setViewportSize({ width: 3440, height: 1440 });
  await expectLoginLayout(page);
  for (const [width, breakpoint] of [
    [1366, 700],
    [320, 512],
    [320, 480],
  ]) {
    const heights: number[] = [];
    for (const height of [breakpoint, breakpoint + 1]) {
      await page.setViewportSize({ width, height });
      const bounds = await panel.boundingBox();
      const fields = await form.boundingBox();
      const logo = await panel.getByRole('img', { name: 'USA', exact: true }).boundingBox();
      if (!bounds || !fields || !logo) throw new Error('Missing log in form or logo');
      const top = fields.y - bounds.y;
      const bottom = bounds.y + bounds.height - fields.y - fields.height;
      expect(logo.x).toBe(24);
      expect(logo.y - bounds.y).toBe(logo.x);
      const logoBottom = logo.y + logo.height;
      expect(fields.y - logoBottom).toBeGreaterThanOrEqual(8);
      if (bounds.y + (top + bottom) / 2 >= logoBottom + 8) {
        expect(Math.abs(top - bottom)).toBeLessThan(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
      heights.push(fields.height);
    }
    expect(Math.abs(heights[1] - heights[0])).toBeLessThan(1);
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toHaveCSS(
    'height',
    '44px',
  );
  await expect(page.getByRole('button', { name: 'Create an account' })).toBeInViewport();
  await page.setViewportSize({ width: 844, height: 390 });
  const logo = await panel.getByRole('img', { name: 'USA', exact: true }).boundingBox();
  const title = await form.getByText('USA Goals', { exact: true }).boundingBox();
  if (!logo || !title) throw new Error('Missing landscape branding');
  const panelBounds = await panel.boundingBox();
  if (!panelBounds) throw new Error('Missing landscape form panel');
  expect(logo.x).toBe(24);
  expect(logo.y - panelBounds.y).toBe(logo.x);
  expect(logo.y).toBeGreaterThanOrEqual(title.y);
  expect(logo.y + logo.height).toBeLessThanOrEqual(title.y + title.height);
  await expect(page.getByRole('button', { name: 'Create an account' })).toBeInViewport({
    ratio: 1,
  });
});

test('only hovering the password eye darkens an icon and Remember me keeps its shape', async ({
  page,
}) => {
  await page.goto('/login');
  const heading = page.getByRole('heading', { name: 'Labs', exact: true });
  const ink = await heading.evaluate((el) => getComputedStyle(el).color);
  for (const name of ['Email', 'Password']) {
    const input = page.getByLabel(name, { exact: true });
    const icon = input.locator('..').locator('svg');
    const idle = await input.evaluate((el) => getComputedStyle(el).borderColor);
    const muted = await icon.evaluate((el) => getComputedStyle(el).color);
    await expect(icon).not.toHaveCSS('color', ink);
    await input.hover();
    await expect(input).not.toHaveCSS('border-color', idle);
    await expect(icon).toHaveCSS('color', muted);
    await expect(input).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await input.focus();
    await heading.hover();
    await expect(icon).toHaveCSS('color', muted);
    await expect(input).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await input.fill('test');
    await expect(icon).toHaveCSS('color', muted);
    await heading.click();
    await expect(icon).toHaveCSS('color', muted);
    await expect(input).not.toHaveCSS('border-color', idle);
    await expect(input).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    if (name === 'Password') {
      await icon.hover();
      await expect(icon).toHaveCSS('color', ink);
      await input.hover();
      await expect(icon).toHaveCSS('color', muted);
    }
  }

  const remember = page.getByRole('checkbox', { name: 'Remember me' });
  const box = await remember.boundingBox();
  await remember.check();
  await expect(remember).toHaveCSS('appearance', 'none');
  await expect(remember).toHaveCSS('border-radius', '4px');
  expect(await remember.boundingBox()).toEqual(box);
  await remember.press('Space');
  await expect(remember).not.toBeChecked();
});

test('toggle password visibility and return from signup or recovery', async ({ page }) => {
  await page.goto('/login');
  const email = page.getByLabel('Email', { exact: true });
  const field = page.getByLabel('Password', { exact: true });
  await expect(email).toHaveAttribute('type', 'email');
  await expect(field).toHaveAttribute('type', 'password');
  const show = page.getByRole('button', { name: 'Show password' });
  const hide = page.getByRole('button', { name: 'Hide password' });
  await expect(show.locator('.lucide-eye-off')).toBeVisible();
  await show.click();
  await expect(field).toHaveAttribute('type', 'text');
  await expect(hide.locator('.lucide-eye')).toBeVisible();
  await hide.click();
  await expect(field).toHaveAttribute('type', 'password');
  await expect(show.locator('.lucide-eye-off')).toBeVisible();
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
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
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

test('create a local reader account and sign back in with Remember me', async ({ page }) => {
  await page.goto('/');
  await signIn(page, true);
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'USA Goals' })).toBeVisible();
  await capture(page, 'home-desktop');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});

test('explore the catalog as a reader', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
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
