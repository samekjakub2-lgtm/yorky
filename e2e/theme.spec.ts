import { expect, test } from '@playwright/test';

// Predvolený tmavý režim a voľba z cookie (src/features/theme/). Prepínač je v profile
// (chránená časť), tu sa overuje, že server tému vykreslí bez bliknutia a nezávisle od systému.
test.describe('téma', () => {
  test.use({ colorScheme: 'light' });

  test('bez cookie je tmavý režim aj pri svetlom systéme', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0b0820');
    const background = await page.evaluate(() =>
      getComputedStyle(document.body).getPropertyValue('--background').trim(),
    );
    expect(background).toBe('#0b0820');
  });

  test('cookie yorky_theme=light prepne na svetlý režim', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'yorky_theme', value: 'light', url: baseURL ?? '' }]);
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fff6ef');
  });
});
