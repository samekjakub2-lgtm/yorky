import { expect, test } from '@playwright/test';

test.describe('právne stránky bez prihlásenia', () => {
  for (const [path, heading] of [
    ['/podmienky', 'Všeobecné obchodné podmienky'],
    ['/sukromie', 'Zásady ochrany súkromia'],
    ['/kontakt', 'Kontakt'],
  ] as const) {
    test(`${path} je verejná a indexovateľná`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index/);
      await expect(
        page
          .getByRole('navigation', { name: 'Právne informácie' })
          .getByRole('link', { name: 'Podmienky používania' }),
      ).toBeVisible();
    });
  }

  test('zásady opisujú čl. 9 GDPR a sprostredkovateľov', async ({ page }) => {
    await page.goto('/sukromie');
    await expect(page.getByRole('heading', { name: /čl\. 9 GDPR/ })).toBeVisible();
    await expect(page.getByText('Supabase Inc.')).toBeVisible();
    await expect(page.getByText('Stripe Payments Europe, Ltd.')).toBeVisible();
  });

  test('úvod a prihlásenie odkazujú na právne stránky', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Ochrana súkromia' }).click();
    await expect(page).toHaveURL(/\/sukromie$/);

    await page.goto('/sign-in?mode=register');
    await expect(page.getByRole('link', { name: 'Podmienkami používania' })).toBeVisible();
  });

  test('robots.txt povoľuje iba právne stránky', async ({ request }) => {
    const body = await (await request.get('/robots.txt')).text();
    expect(body).toContain('Allow: /podmienky');
    expect(body).toContain('Disallow: /');
  });

  test('súhlasy a export vyžadujú prihlásenie', async ({ page, request }) => {
    await page.goto('/suhlas');
    await expect(page).toHaveURL(/\/sign-in$/);
    const response = await request.get('/api/me/export', { maxRedirects: 0 });
    expect(response.headers()['content-type'] ?? '').not.toContain('application/zip');
  });
});
