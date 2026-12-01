import { expect, test } from '@playwright/test';

// Prepínač SK | CZ: ručná voľba má prednosť pred jazykom prehliadača, mení UI bez reloadu
// a pamätá si ju cookie (src/features/locale/).
test.describe('prepínač jazyka', () => {
  test.use({ locale: 'cs-CZ' });

  test('ručná voľba prepíše jazyk prehliadača bez reloadu a pretrvá', async ({ page, context }) => {
    await page.goto('/sign-in');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');

    // Značka v okne prežije iba soft navigáciu (router.refresh), nie tvrdý reload.
    await page.evaluate(() => Object.assign(window, { __noReload: true }));
    await page.getByRole('radio', { name: 'Slovenčina' }).click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'sk');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vitaj v Yorky');
    await expect(page.getByRole('radio', { name: 'Slovenčina' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(await page.evaluate(() => '__noReload' in window)).toBe(true);

    const cookie = (await context.cookies()).find((c) => c.name === 'NEXT_LOCALE');
    expect(cookie?.value).toBe('sk');
    expect(cookie?.httpOnly).toBe(true);

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'sk');
  });

  test('úvodka: prepínač prejde medzi / a /cs', async ({ page }) => {
    await page.goto('/cs');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');

    await page.getByRole('radio', { name: 'Slovenčina' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'sk');

    await page.getByRole('radio', { name: 'Čeština' }).click();
    await expect(page).toHaveURL(/\/cs$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  });
});
