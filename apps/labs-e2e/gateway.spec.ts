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
  expect(await page.evaluate(() => document.fonts.check('700 120px Manuka'))).toBe(true);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/usa-logo.svg');
  await expect(panel.locator('figcaption')).toHaveCount(0);
  const fields = await panel.locator('form').boundingBox();
  const logo = await cornerLogo.boundingBox();
  const title = await wordmark.boundingBox();
  if (!logo || !fields || !title) {
    throw new Error('Missing login branding or form');
  }
  expect(logo.width / logo.height).toBeCloseTo(61.5 / 24.164);
  expect(logo.width).toBe(56);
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
    await page.waitForURL((url) => url.pathname !== '/login');
    expect(await (await page.request.get('/api/auth/me')).json()).toMatchObject({
      authenticated: true,
    });
  } catch {
    // Keep secrets out of Playwright's failure context.
    await page.close();
    throw new Error('Local reader authentication failed.');
  }
  await expect(page.getByRole('button', { name: 'Team administrator' })).toHaveCount(0);
}

async function signOutFromHome(page: Page) {
  if (new URL(page.url()).pathname !== '/') await page.goto('/');
  const nav = page.getByLabel('Homepage navigation');
  await nav.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('');
  expect((await page.request.get('/api/agencies')).status()).toBe(401);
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
  await signOutFromHome(page);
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
  const login = page.getByRole('heading', { name: 'Login', exact: true });
  await expect(login).toBeVisible();
  await expect(page.locator('[data-login-form-panel] header img')).toHaveCount(0);
  await expect(page.locator('.login-wordmark')).toHaveCSS('text-align', 'center');
  const offset = await login.evaluate((heading) => {
    const range = document.createRange();
    range.selectNodeContents(heading);
    const text = range.getBoundingClientRect();
    const header = heading.parentElement!.getBoundingClientRect();
    return text.left + text.width / 2 - (header.left + header.width / 2);
  });
  expect(Math.abs(offset)).toBeLessThan(1);
  await expect(page.locator('label[for="email"]')).not.toHaveCSS('text-align', 'center');
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use dummy account' })).toHaveCount(0);
  await expectLoginLayout(page);
  await expect(page.getByText('USA Goals', { exact: true })).toHaveCSS('font-size', '120px');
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
      expect(logo.width).toBe(56);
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
  const heading = page.getByRole('heading', { name: 'Login', exact: true });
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

test('one click opens USA Goals Home for the sample account, even from a plan link', async ({
  page,
}) => {
  await page.goto('/extraction/1625?view=text#objective-1.1');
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
  await expect(page).toHaveTitle('USA Goals');
  await expect(page.getByRole('link', { name: /^Explore/ })).toHaveAttribute('href', '/explore');
  await expect(page.getByRole('link', { name: 'Review' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Team administrator' })).toHaveCount(0);
  const notice = page.getByLabel('Prototype notice');
  const nav = page.getByLabel('Homepage navigation');
  const avatar = nav.getByText('IM', { exact: true });
  const frame = avatar.locator('..');
  const identity = nav.getByText('Team Administrator', { exact: true });
  const signOut = page.getByRole('button', { name: 'Sign out', exact: true });
  for (const [width, height, inset] of [
    [1440, 960, 40],
    [390, 844, 24],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(notice.getByRole('button')).toHaveCount(0);
    await expect(notice.getByRole('img', { name: 'U.S. flag' })).toBeVisible();
    await expect(signOut).toBeInViewport();
    await expect(avatar).toBeInViewport();
    await expect(nav.getByText('Ivan Metzger')).toBeAttached();
    const roleBox = await identity.boundingBox();
    if (width >= 640) expect(roleBox!.width).toBeGreaterThan(40);
    else expect(roleBox!.width).toBeLessThanOrEqual(1);
    await expect(avatar).toHaveCSS('font-family', /franklin-gothic-condensed/);
    await expect(avatar).toHaveCSS('font-weight', '600');
    await expect(avatar).toHaveCSS('background-color', 'rgb(201, 174, 98)');
    await expect(frame).toHaveCSS('border-color', await signOut.evaluate((el) => getComputedStyle(el).borderColor));
    const circle = await frame.boundingBox();
    const button = await signOut.boundingBox();
    const message = await notice.locator('p').boundingBox();
    if (!button || !message) throw new Error('Missing sign out button or prototype notice');
    expect(button.x + button.width).toBe(width - inset);
    expect(circle?.x).toBe(inset);
    expect(circle!.y + circle!.height / 2).toBe(button.y + button.height / 2);
    expect(Math.abs(message.x + message.width / 2 - width / 2)).toBeLessThan(1);
    await capture(page, 'home-sample-' + width);
  }
  await signOutFromHome(page);
  expect(posts).toEqual(['/api/auth/demo', '/api/auth/logout']);
  await page.goto('/');
  await expect(page).toHaveURL('/login');
});

test('Home adapts the cards and keeps the tagline clear on short windows and phones', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page.locator('meta[name="labs-local-inbox"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  const heading = page.getByRole('heading', { name: 'USA Goals' });
  await expect(heading).toBeVisible();
  expect(await heading.ariaSnapshot()).toBe('- heading "USA Goals" [level=1]');
  await page.evaluate(() => document.fonts.ready);

  for (const { width, height, columns, allowScroll, stacked } of [
    { width: 1440, height: 960, columns: 3 },
    { width: 1440, height: 600, columns: 3 },
    { width: 931, height: 858, columns: 3 },
    { width: 849, height: 837, columns: 3 },
    { width: 768, height: 837, columns: 3 },
    { width: 767, height: 837, columns: 1 },
    { width: 718, height: 837, columns: 1 },
    { width: 909, height: 628, columns: 3 },
    { width: 844, height: 390, columns: 3 },
    { width: 568, height: 320, columns: 3, allowScroll: true },
    { width: 540, height: 548, columns: 1 },
    { width: 640, height: 960, columns: 1 },
    { width: 639, height: 960, columns: 1, stacked: true },
    { width: 500, height: 890, columns: 1, stacked: true },
    { width: 390, height: 844, columns: 1, stacked: true },
    { width: 375, height: 667, columns: 1, stacked: true },
    { width: 320, height: 568, columns: 1, allowScroll: true },
  ]) {
    await test.step(`${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await expect(page.locator('.home-mobile-art')).toHaveCount(width < 640 ? 1 : 0);
      const layout = await page.locator('.homepage').evaluate((home) => {
        const bounds = (selector: string) => home.querySelector(selector)!.getBoundingClientRect();
        const heading = home.querySelector('h1')!;
        const title = heading.getBoundingClientRect();
        // The row's negative margin removes the space above Manuka's capitals.
        const row = home.querySelector('.home-wordmark-row')!;
        const inkTop = title.top - Math.min(0, parseFloat(getComputedStyle(row).marginTop));
        const [usa, goals] = heading.querySelectorAll('[data-word]');
        const outlines = [heading, usa, goals].map((element) =>
          getComputedStyle(element, '::after'),
        );
        const tagline = home.querySelector('.home-tagline')!;
        const taglineBox = tagline.getBoundingClientRect();
        const taglineStyle = getComputedStyle(tagline);
        const grid = bounds('.home-actions');
        const artwork = [...home.querySelectorAll('img')].map((img) => img.getBoundingClientRect());
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          height: document.documentElement.scrollHeight,
          gapAbove: inkTop - bounds('header button').bottom,
          gapBelow: bounds('.home-hero').bottom - taglineBox.bottom,
          taglineLines: Math.round(taglineBox.height / parseFloat(taglineStyle.lineHeight)),
          taglineSize: parseFloat(taglineStyle.fontSize),
          titleWidth: title.width,
          rowHeight: grid.height,
          cards: [...home.querySelectorAll('.home-action')].map((card) => {
            const box = card.getBoundingClientRect();
            const copy = card.querySelector('.home-action-description')!.getBoundingClientRect();
            return { x: box.x, y: box.y, bottomPadding: box.bottom - copy.bottom };
          }),
          // The moving artwork should meet the letter outline, even in the narrow layout.
          titleBackground: getComputedStyle(heading).backgroundColor,
          outlineCount: outlines.filter(
            (style) => style.content !== 'none' && parseFloat(style.webkitTextStrokeWidth) > 0,
          ).length,
          usa: usa.getBoundingClientRect().toJSON(),
          goals: goals.getBoundingClientRect().toJSON(),
          // With reduced motion, every visible illustration should fit beside the title.
          artCount: artwork.filter((box) => box.width > 0).length,
          artCenters: artwork.map((box) => box.y + box.height / 2),
          artClear: artwork.every((box) => box.right <= title.left || box.left >= title.right),
        };
      });
      expect(layout.overflow).toBe(0);
      expect(layout.gapBelow).toBeGreaterThanOrEqual(19);
      if (width < 640) expect(Math.abs(2 * layout.gapAbove - layout.gapBelow)).toBeLessThan(1);
      expect(layout.taglineLines).toBe(1);
      if (width >= 640 && width <= 960 && height >= 800) {
        expect(layout.titleWidth).toBeGreaterThan(width * 0.5);
        expect(layout.taglineSize).toBeGreaterThanOrEqual(width * 0.029);
      }
      if (width >= 768 && height > 480) expect(layout.taglineSize).toBeGreaterThanOrEqual(24);
      expect(layout.cards).toHaveLength(3);
      expect(layout.cards.every((card) => card.bottomPadding >= 9)).toBe(true);
      expect(layout.titleBackground).toBe('rgba(0, 0, 0, 0)');
      expect(layout.outlineCount).toBe(stacked ? 2 : 1);
      const { usa, goals } = layout;
      if (stacked) {
        const [top, , middle, , bottom] = layout.artCenters;
        expect(Math.abs(bottom - (goals.y + goals.height * 0.445))).toBeLessThan(1);
        expect(Math.abs(middle - (top + bottom) / 2)).toBeLessThan(1);
        expect(layout.taglineSize).toBeGreaterThanOrEqual(20);
        expect(usa.top + usa.height * 0.95).toBeLessThan(goals.top);
        expect(usa.height).toBeGreaterThan(goals.height);
        expect(Math.abs(usa.width - goals.width)).toBeLessThan(1);
      } else {
        expect(usa.top).toBe(goals.top);
        expect(usa.right).toBeLessThan(goals.left);
      }
      expect(layout.artCount).toBe(width < 640 ? 6 : width >= 768 ? 4 : 2);
      expect(layout.artClear).toBe(true);
      const [first, second, third] = layout.cards;
      if (columns === 3) {
        expect([second.y, third.y]).toEqual([first.y, first.y]);
        if (!allowScroll) expect(layout.rowHeight).toBeLessThanOrEqual(height * 0.36);
      } else {
        expect([second.x, third.x]).toEqual([first.x, first.x]);
        expect(first.y).toBeLessThan(second.y);
        expect(second.y).toBeLessThan(third.y);
      }
      // System fallback fonts on the narrowest phones can require an extra line.
      if (!allowScroll) expect(layout.height).toBe(height);
    });
  }
  await signOutFromHome(page);
});

test('Home passes each mobile illustration through three rows and back to the start', async ({
  page,
}) => {
  await page.setViewportSize({ width: 500, height: 884 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/login');
  await expect(page.locator('meta[name="labs-local-inbox"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  const items = page.locator('.home-mobile-art-item');
  await expect(items.first()).toBeAttached();

  // Seek the actual CSS animation so the test covers a full lap without a timer.
  const route = await items.first().evaluate((item) => {
    const animation = item.getAnimations()[0];
    animation.pause();
    const { duration, delay } = animation.effect!.getComputedTiming();
    const track = item.parentElement!.getBoundingClientRect();
    const position = (lap: number) => {
      animation.currentTime = (1 + lap) * Number(duration) + delay;
      const box = item.getBoundingClientRect();
      return {
        row: Math.round((box.top - track.top) / box.height),
        x: box.left,
        outside:
          box.right <= track.left + 1 ? 'left' : box.left >= track.right - 1 ? 'right' : null,
      };
    };
    return [0, 1, 2].map((row) => ({
      start: position((row + 0.2) / 3),
      end: position((row + 0.8) / 3),
      exit: position((row + 0.9999) / 3),
      reentry: position((row + 1.0001) / 3),
    }));
  });
  for (const [row, { start, end, exit, reentry }] of route.entries()) {
    expect([start.row, end.row, exit.row, reentry.row]).toEqual([row, row, row, (row + 1) % 3]);
    expect(end.x > start.x).toBe(row !== 1);
    expect(exit.outside).toBe(row === 1 ? 'left' : 'right');
    expect(reentry.outside).toBe(row === 0 ? 'right' : 'left');
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(items).toHaveCount(6);
  await expect(items.first()).toHaveCSS('animation-name', 'none');
  await page.setViewportSize({ width: 640, height: 884 });
  await expect(items).toHaveCount(0);
  await signOutFromHome(page);
});

test('former preview links return to Home and a failed sign-out can be retried', async ({
  page,
}) => {
  await page.goto('/apps/usa-goals#comments');
  await expect(page.locator('meta[name="labs-local-inbox"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL('/');
  for (const path of [
    '/apps',
    '/apps/usa-goals#comments',
    '/usa-goals',
    '/login?next=%2Fexplore',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL('/');
  }

  const button = page.getByRole('button', { name: 'Sign out', exact: true });
  await page.route(
    '**/api/auth/logout',
    async (route) => {
      await expect(page.getByRole('button', { name: 'Signing out…' })).toBeDisabled();
      await route.fulfill({ status: 503, json: { error: 'Unavailable' } });
    },
    { times: 1 },
  );
  await button.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Couldn’t sign out');
  await expect(button).toBeEnabled();
  await expect(page).toHaveURL('/');
  await signOutFromHome(page);
});

test('create a local reader account and sign back in with Remember me', async ({ page }) => {
  await page.goto('/login?reader=1');
  await signIn(page, true);
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'USA Goals' })).toBeVisible();
  await capture(page, 'home-desktop');
  await signOutFromHome(page);
});

test('a reader can resume Explore and return Home to sign out without catalog data', async ({
  page,
}) => {
  const destination = '/explore?type=goals#results';
  await page.route('**/api/search/catalog**', (route) =>
    route.fulfill({ status: 503, json: { detail: 'Catalog unavailable' } }),
  );
  await page.goto(destination);
  await signIn(page);
  await expect(page).toHaveURL(destination);
  await expect(page.getByText('Signed in as', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page).toHaveURL('/');
  await signOutFromHome(page);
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
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  await signOutFromHome(page);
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
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  await signOutFromHome(page);
});
