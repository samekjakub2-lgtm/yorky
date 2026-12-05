import { expect, type Page, test } from '@playwright/test';

/** Stránka sa nesmie na PC posúvať do strán (nič nepretŕča cez okraj). */
async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('úvodka na PC: slogan a sľub súkromia v dvoch stĺpcoch', async ({ page }) => {
  await page.goto('/');
  const register = page.getByRole('link', { name: 'Vytvoriť účet' });
  const privacy = page.getByRole('heading', { level: 2 }).first();
  await expect(register).toBeVisible();
  await expect(privacy).toBeVisible();

  const left = await register.boundingBox();
  const right = await privacy.boundingBox();
  expect(left && right && right.x > left.x + left.width).toBe(true);
  await expectNoHorizontalScroll(page);
});

test('prihlásenie na PC: formulár ako karta uprostred, nie na celú šírku', async ({ page }) => {
  await page.goto('/sign-in');
  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  const box = await main.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  expect(box.width).toBeLessThanOrEqual(448);
  // Vycentrované: rovnaký okraj vľavo aj vpravo (±2 px).
  expect(Math.abs(box.x - (1440 - box.x - box.width))).toBeLessThanOrEqual(2);
  await expectNoHorizontalScroll(page);
});

test('chránená sekcia na PC stále vyžaduje prihlásenie', async ({ page }) => {
  await page.goto('/chat');
  await expect(page).toHaveURL(/\/sign-in/);
});
