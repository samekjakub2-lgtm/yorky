import { expect, type Page, test } from '@playwright/test';

const SITE = 'https://www.yorky.sk';

/** Typ každej stránky SEO modulu: SK/CZ cesta, nadpis a očakávaný typ JSON-LD. */
const PAGES = [
  { path: '/', alt: '/cs', lang: 'sk', jsonLd: 'WebApplication' },
  { path: '/cs', alt: '/', lang: 'cs', jsonLd: 'WebApplication' },
  { path: '/sprievodca', alt: '/cs/pruvodce', lang: 'sk', jsonLd: 'BreadcrumbList' },
  { path: '/cs/pruvodce', alt: '/sprievodca', lang: 'cs', jsonLd: 'BreadcrumbList' },
  {
    path: '/sprievodca/bezpecne-prve-stretnutie-checklist',
    alt: '/cs/pruvodce/bezpecna-prvni-schuzka-checklist',
    lang: 'sk',
    jsonLd: 'Article',
  },
  {
    path: '/cs/pruvodce/co-prozrazuji-fotky-a-poloha',
    alt: '/sprievodca/co-prezradzaju-fotky-a-poloha',
    lang: 'cs',
    jsonLd: 'Article',
  },
  { path: '/mesta/bratislava', alt: '/cs/mesta/bratislava', lang: 'sk', jsonLd: 'FAQPage' },
  { path: '/cs/mesta/brno', alt: '/mesta/brno', lang: 'cs', jsonLd: 'FAQPage' },
] as const;

const abs = (path: string) => (path === '/' ? SITE : `${SITE}${path}`);

async function jsonLdTypes(page: Page): Promise<string[]> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.flatMap((text) => {
    const data: unknown = JSON.parse(text);
    return (Array.isArray(data) ? data : [data]).map((item) => String(item['@type']));
  });
}

test.describe('SEO stránky bez prihlásenia', () => {
  for (const { path, alt, lang, jsonLd } of PAGES) {
    test(`${path} je verejná a indexovateľná`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      expect(response?.headers()['x-robots-tag']).toBeUndefined();
      await expect(page).toHaveURL(new RegExp(`${path === '/' ? '/' : path}$`));
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index/);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{60,}/);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', abs(path));
      const [sk, cs] = lang === 'sk' ? [path, alt] : [alt, path];
      await expect(page.locator('link[rel="alternate"][hreflang="sk-SK"]')).toHaveAttribute(
        'href',
        abs(sk),
      );
      await expect(page.locator('link[rel="alternate"][hreflang="cs-CZ"]')).toHaveAttribute(
        'href',
        abs(cs),
      );
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', abs(path));
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        `${SITE}/og/yorky.jpg`,
      );
      expect(await jsonLdTypes(page)).toContain(jsonLd);
    });
  }

  test('jazyk verejného obsahu určuje URL, nie cookie', async ({ page, context }) => {
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'sk', url: 'http://127.0.0.1:3100' }]);
    await page.goto('/cs/mesta/praha');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
    await expect(
      page.getByRole('link', { name: 'Podívat se na lidi v okolí' }).first(),
    ).toBeVisible();

    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'cs', url: 'http://127.0.0.1:3100' }]);
    await page.goto('/mesta/praha');
    await expect(page.locator('html')).toHaveAttribute('lang', 'sk');
    await expect(page.getByRole('link', { name: 'Pozrieť ľudí v okolí' }).first()).toBeVisible();
  });

  test('podvrhnutá hlavička jazyka neprepíše jazyk aplikácie', async ({ request }) => {
    const response = await request.get('/sign-in', { headers: { 'x-yorky-locale': 'cs' } });
    expect(await response.text()).toContain('lang="sk"');
  });

  test('neexistujúci článok a mesto vrátia 404', async ({ request }) => {
    for (const path of ['/sprievodca/neexistuje', '/mesta/viedne', '/cs/pruvodce/nic']) {
      expect((await request.get(path)).status(), path).toBe(404);
    }
  });

  test('článok má CTA, súvisiace články a prepínač jazyka', async ({ page }) => {
    await page.goto('/sprievodca/co-prezradzaju-fotky-a-poloha');
    await expect(page.getByText('Zoznamka, ktorá ťa neprezradí')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Vytvoriť účet zadarmo' })).toHaveAttribute(
      'href',
      '/sign-in?mode=register',
    );
    await expect(page.getByRole('heading', { name: 'Mohlo by ťa zaujímať' })).toBeVisible();
    await page.getByRole('link', { name: 'Číst česky' }).click();
    await expect(page).toHaveURL(/\/cs\/pruvodce\/co-prozrazuji-fotky-a-poloha$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  });

  test('stránka mesta: FAQ funguje palcom a zhoduje sa s JSON-LD', async ({ page }) => {
    await page.goto('/mesta/kosice');
    const summaries = page.locator('details summary');
    const count = await summaries.count();
    expect(count).toBeGreaterThanOrEqual(3);
    await summaries.first().click();
    await expect(page.locator('details').first()).toHaveAttribute('open', '');
    const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
    const faq = (JSON.parse(ld ?? '[]') as { '@type': string; mainEntity?: unknown[] }[]).find(
      (item) => item['@type'] === 'FAQPage',
    );
    expect(faq?.mainEntity).toHaveLength(count);
  });

  test('úvodka odkazuje na Sprievodcu a mestá', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Sprievodca a mestá' });
    await expect(nav.getByRole('link', { name: 'Bratislava' })).toHaveAttribute(
      'href',
      '/mesta/bratislava',
    );
    await nav.getByRole('link', { name: 'Sprievodca' }).click();
    await expect(page).toHaveURL(/\/sprievodca$/);
  });

  test('žiadny vodorovný scroll na 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const path of [
      '/sprievodca/bezpecne-prve-stretnutie-checklist',
      '/sprievodca/alternativa-ku-grindru',
      '/cs/pruvodce/coming-out-vlastnim-tempem',
      '/mesta/banska-bystrica',
    ]) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });

  test('stránky nenačítavajú nič z cudzích domén (prísna CSP)', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (msg) => {
      if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
    });
    const external: string[] = [];
    page.on('request', (req) => {
      if (!req.url().startsWith('http://127.0.0.1:3100')) external.push(req.url());
    });
    // Nonce CSP zatiaľ nemáme; overíme aspoň, že stránky vystačia s vlastnou doménou.
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() !== 'document') return route.continue();
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'content-security-policy':
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        },
      });
    });
    for (const path of ['/', '/sprievodca/co-prezradzaju-fotky-a-poloha', '/cs/mesta/praha']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
    }
    expect(violations).toEqual([]);
    expect(external).toEqual([]);
  });

  test('robots.txt a sitemap.xml sú dostupné bez prihlásenia', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toContain('Allow: /sprievodca');
    expect(robots).toContain('Allow: /cs');
    expect(robots).toContain('Disallow: /');
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(robots).not.toContain('admin');

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain(`<loc>${SITE}/sprievodca/bezpecne-prve-stretnutie-checklist</loc>`);
    expect(xml).toContain(`<loc>${SITE}/cs/mesta/olomouc</loc>`);
    expect(xml).toContain('hreflang="cs-CZ"');
  });

  test('service worker necachuje HTML verejných stránok', async ({ page }) => {
    await page.goto('/sprievodca');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.goto('/mesta/brno');
    const cached = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const req of await cache.keys()) urls.push(new URL(req.url).pathname);
      }
      return urls;
    });
    expect(
      cached.filter((u) => !u.startsWith('/_next/static/') && !u.startsWith('/icons/')),
    ).toEqual([]);
  });
});
