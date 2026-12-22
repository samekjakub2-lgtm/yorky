import { expect, test } from '@playwright/test';

test.describe('bez prihlásenia', () => {
  test('úvodná stránka ukáže slogan a vedie na registráciu', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Kde pasív vždy nájde');
    await page.getByRole('link', { name: 'Vytvoriť účet' }).click();
    await expect(page).toHaveURL(/\/sign-in\?mode=register$/);
    await expect(page.getByRole('button', { name: 'Poslať kód' })).toBeVisible();
  });

  test('chránená stránka presmeruje na prihlásenie', async ({ page }) => {
    await page.goto('/discover');
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('Karty (/swipe) bez prihlásenia presmerujú na prihlásenie', async ({ page }) => {
    await page.goto('/swipe');
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('onboarding bez prihlásenia presmeruje na prihlásenie', async ({ page }) => {
    await page.goto('/onboarding');
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('konverzácia bez prihlásenia presmeruje na prihlásenie', async ({ page }) => {
    await page.goto('/chat/00000000-0000-0000-0000-000000000000');
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('nastavenie hesla bez prihlásenia presmeruje na prihlásenie', async ({ page }) => {
    await page.goto('/set-password');
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('neexistujúca adresa ukáže 404 v slovenčine a češtine s cestou domov', async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto('/neexistuje-123');
    await expect(page.getByRole('heading', { name: 'Túto stránku sme nenašli' })).toBeAttached();
    await expect(page.getByRole('link', { name: 'Domov' })).toHaveAttribute('href', '/');
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'cs', url: baseURL ?? '' }]);
    await page.reload();
    await expect(page.getByRole('link', { name: 'Domů' })).toBeVisible();
  });

  test('admin panel sa nedá odlíšiť od neexistujúcej adresy', async ({ request }) => {
    const unknown = await request.get('/neexistuje-123', { maxRedirects: 0 });
    expect(unknown.status()).toBe(404);
    const title = /<title>[^<]*<\/title>/;
    const unknownTitle = title.exec(await unknown.text())?.[0];
    expect(unknownTitle).toContain('Túto stránku sme nenašli');
    for (const path of [
      '/admin',
      '/admin/reports',
      '/admin/users/00000000-0000-0000-0000-000000000000',
    ]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
      expect(response.headers()['x-robots-tag'], path).toBe('noindex, nofollow');
      expect(response.headers()['location'], path).toBeUndefined();
      expect(title.exec(await response.text())?.[0], path).toBe(unknownTitle);
    }
  });

  test('robots.txt nespomína admin a právne stránky nemajú noindex hlavičku', async ({
    request,
  }) => {
    const robots = await request.get('/robots.txt');
    expect(await robots.text()).not.toContain('admin');
    const terms = await request.get('/podmienky');
    expect(terms.headers()['x-robots-tag']).toBeUndefined();
  });

  test('prihlásenie heslom, kód iba pre registráciu a zabudnuté heslo', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.getByLabel('Heslo')).toBeVisible();
    await page.getByRole('button', { name: 'Vytvoriť účet' }).click();
    await expect(page.getByRole('button', { name: 'Poslať kód' })).toBeVisible();
    await page.getByRole('button', { name: 'Späť na prihlásenie heslom' }).click();
    await expect(page.getByRole('button', { name: 'Prihlásiť sa' })).toBeVisible();
  });

  test('predvolený jazyk je slovenčina', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.locator('html')).toHaveAttribute('lang', 'sk');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vitaj v Yorky');
  });

  test('čeština podľa Accept-Language', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'cs-CZ' });
    const page = await context.newPage();
    await page.goto('/sign-in');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vítej v Yorky');
    await context.close();
  });

  test('cookie s jazykom má prednosť', async ({ context, page }) => {
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'cs', url: 'http://127.0.0.1:3100' }]);
    await page.goto('/sign-in');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  });
});

test.describe('mobile-first', () => {
  test('na šírke 360 px nič nepreteká a tlačidlá majú min. 44 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/sign-in');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    for (const button of await page.getByRole('button').all()) {
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('PWA', () => {
  test('manifest je platný a lokalizovaný', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest', {
      headers: { 'Accept-Language': 'cs' },
    });
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest.display).toBe('standalone');
    expect(manifest.lang).toBe('cs');
    expect(manifest.description).toContain('Seznamka');
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    );
  });

  test('service worker necachuje stránky ani dáta', async ({ request }) => {
    const response = await request.get('/serwist/sw.js');
    expect(response.ok()).toBe(true);
    const source = await response.text();
    // Precache obsahuje iba statické súbory buildu a ikony.
    const urls = [...source.matchAll(/\burl"?:\s*"([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url, url).toMatch(/^\/(_next\/static\/|icons\/)/);
    }
  });

  test('bezpečnostné hlavičky', async ({ request }) => {
    const response = await request.get('/sign-in');
    const headers = response.headers();
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['permissions-policy']).toContain('geolocation=(self)');
    expect(headers['x-powered-by']).toBeUndefined();
  });
});
