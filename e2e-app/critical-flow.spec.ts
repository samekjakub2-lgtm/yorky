import { randomUUID } from 'node:crypto';

import { type BrowserContext, expect, type Page, test } from '@playwright/test';

import sk from '../messages/sk.json';
import { admin, countCloudUrls, findTraces, findUserId, readCode, removeUser } from './backend';
import { requireLocalEnv } from './env';
import { createPhotoWithExif, EXIF_MARKER } from './photo';

type Account = { name: string; email: string; password: string; page: Page };

const RUN = randomUUID().slice(0, 8);
const env = requireLocalEnv();
const contexts: BrowserContext[] = [];
const emails: string[] = [];

/** Doplní `{premenné}` do prekladu – testy čítajú rovnaké texty ako appka. */
function text(message: string, values: Record<string, string>): string {
  return message.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

const openProfile = (name: string) => text(sk.discovery.openProfile, { name });

test.beforeAll(async ({ request }) => {
  // Zostavená appka musí hovoriť s lokálnou databázou a databáza nesmie volať produkciu.
  const csp = (await request.get('/sign-in')).headers()['content-security-policy'] ?? '';
  expect(csp).toContain(new URL(env.supabaseUrl).origin);
  expect(csp).not.toContain('supabase.co');
  expect(countCloudUrls()).toBe(0);
});

test.afterAll(async () => {
  await Promise.all(contexts.map((context) => context.close()));
  for (const email of emails) await removeUser(email);
});

test('/api/health: iba s tokenom, prečíta databázu', async ({ request }) => {
  expect((await request.get('/api/health')).status()).toBe(404);
  const wrong = await request.get('/api/health', { headers: { Authorization: 'Bearer zly' } });
  expect(wrong.status()).toBe(404);
  const ok = await request.get('/api/health', {
    headers: { Authorization: `Bearer ${env.healthcheckToken}` },
  });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual({ status: 'ok' });
});

test('registrácia → profil a fotka → match → chat → blok a odblokovanie → zmazanie účtu', async ({
  browser,
}) => {
  const newAccount = async (label: string): Promise<Account> => {
    const context = await browser.newContext();
    contexts.push(context);
    const email = `e2e-${label.toLowerCase()}-${RUN}@example.test`;
    emails.push(email);
    return {
      name: `${label} ${RUN}`,
      email,
      password: `E2e-${randomUUID()}`,
      page: await context.newPage(),
    };
  };
  const a = await newAccount('Adam');
  const b = await newAccount('Boris');

  await test.step('registrácia oboch účtov', async () => {
    await register(a);
    await register(b);
  });

  await test.step('odhlásenie a prihlásenie heslom', async () => {
    await a.page.goto('/profile?tab=nastavenia');
    await a.page.getByRole('button', { name: sk.profile.signOut }).click();
    await expect(a.page).toHaveURL(/\/sign-in/);
    await a.page.getByLabel(sk.auth.emailLabel).fill(a.email);
    await a.page.getByLabel(sk.auth.passwordLabel).fill(a.password);
    await a.page.getByRole('button', { name: sk.auth.signIn, exact: true }).click();
    await expect(a.page).toHaveURL(/\/discover/);
  });

  const bio = `Testovací popis ${RUN}`;
  await test.step('úprava profilu a nahratie fotky', async () => {
    await a.page.goto('/profile');
    await a.page.getByLabel(sk.profile.details.bioLabel).fill(bio);
    await a.page.getByRole('button', { name: sk.profile.saveBar.save }).click();
    await expect(a.page.getByText(sk.profile.saveBar.saved)).toBeVisible();

    await a.page.locator('#profile-panel-upravit input[type="file"]').setInputFiles({
      name: 'fotka.jpg',
      mimeType: 'image/jpeg',
      buffer: await createPhotoWithExif(a.page),
    });
    await expect(a.page.getByRole('button', { name: sk.profile.photos.openMain })).toBeVisible();

    const { data: photos } = await admin
      .from('profile_photos')
      .select('storage_path')
      .eq('user_id', await userId(a));
    expect(photos).toHaveLength(1);
    const { data: file } = await admin.storage
      .from('profile-photos')
      .download(photos![0]!.storage_path);
    const stored = Buffer.from(await file!.arrayBuffer()).toString('latin1');
    expect(stored.length).toBeGreaterThan(1000);
    expect(stored).not.toContain(EXIF_MARKER);
    expect(stored).not.toContain('Exif');
  });

  await test.step('like z oboch strán a match', async () => {
    await openFromDiscover(a.page, b.name);
    await a.page.getByRole('button', { name: sk.discovery.like, exact: true }).click();
    await expect(
      a.page.getByRole('button', { name: sk.discovery.liked, exact: true }),
    ).toBeEnabled();

    await openFromDiscover(b.page, a.name);
    await expect(b.page.getByText(bio)).toBeVisible();
    await b.page.getByRole('button', { name: sk.discovery.like, exact: true }).click();
    await expect(
      b.page.getByText(text(sk.discovery.profile.match, { name: a.name })),
    ).toBeVisible();

    await a.page.goto('/likes');
    const matches = a.page.locator('section', {
      has: a.page.getByRole('heading', { name: sk.likes.matches.title, exact: true }),
    });
    await expect(matches.getByText(b.name)).toBeVisible();
  });

  await test.step('správy v chate prídu bez obnovenia stránky', async () => {
    const first = `Ahoj ${randomUUID()}`;
    const reply = `Nazdar ${randomUUID()}`;
    await openFromDiscover(a.page, b.name);
    await a.page.getByRole('button', { name: sk.discovery.profile.message }).click();
    await expect(a.page).toHaveURL(/\/chat\/.+/);
    await sendMessage(a.page, first);

    await b.page.goto('/chat');
    await b.page.getByRole('link', { name: new RegExp(a.name) }).click();
    await expect(
      b.page.getByRole('region').or(b.page.locator('section')).getByText(first),
    ).toBeVisible();
    await sendMessage(b.page, reply);
    await expect(a.page.locator('section').getByText(reply)).toBeVisible();
  });

  await test.step('blok skryje obe strany', async () => {
    await openFromDiscover(a.page, b.name);
    const menu = text(sk.profileDetail.menu.open, { name: b.name });
    await a.page.getByRole('button', { name: menu }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: sk.safety.block }).click();
    await expect(
      a.page.getByText(text(sk.discovery.profile.blockConfirm, { name: b.name })),
    ).toBeVisible();
    await a.page.getByRole('dialog').getByRole('button', { name: sk.safety.block }).click();
    await expect(a.page).toHaveURL(/\/discover$/);

    await expectNotNearby(a.page, b.name);
    await expectNotNearby(b.page, a.name);
    await b.page.goto('/chat');
    await expect(b.page.getByText(sk.chat.empty)).toBeVisible();
  });

  await test.step('odblokovanie v Nastaveniach', async () => {
    await a.page.goto('/profile?tab=nastavenia');
    await a.page.getByRole('link', { name: new RegExp(sk.safety.blocked.title) }).click();
    await a.page
      .getByRole('button', { name: text(sk.safety.blocked.unblockLabel, { name: b.name }) })
      .click();
    await a.page
      .getByRole('dialog')
      .getByRole('button', { name: sk.safety.blocked.unblock, exact: true })
      .click();
    await expect(a.page.getByText(sk.safety.blocked.empty)).toBeVisible();

    await a.page.goto('/discover');
    await expect(a.page.getByRole('link', { name: openProfile(b.name) }).first()).toBeVisible();
    await b.page.goto('/discover');
    await expect(b.page.getByRole('link', { name: openProfile(a.name) }).first()).toBeVisible();
  });

  await test.step('zmazanie účtov nenechá žiadne dáta ani súbory', async () => {
    for (const account of [a, b]) {
      const id = await userId(account);
      expect(findTraces(id)).not.toEqual([]);
      await account.page.goto('/profile?tab=nastavenia');
      await account.page.getByRole('button', { name: sk.profile.deleteAccount }).click();
      await account.page
        .getByRole('alertdialog')
        .getByRole('button', { name: sk.profile.deleteAccount })
        .click();
      await expect(account.page).toHaveURL(/\/sign-in/, { timeout: 30_000 });
      expect(findTraces(id)).toEqual([]);
    }
  });
});

async function userId(account: Account): Promise<string> {
  const id = await findUserId(account.email);
  if (!id) throw new Error('Testovací účet neexistuje');
  return id;
}

async function register({ page, email, password, name }: Account): Promise<void> {
  await page.goto('/sign-in?mode=register');
  await page.getByLabel(sk.auth.emailLabel).fill(email);
  await page.getByRole('button', { name: sk.auth.sendCode }).click();
  await expect(page.getByLabel(sk.auth.codeLabel)).toBeVisible();
  let code: string | null = null;
  await expect.poll(async () => (code = await readCode(email))).not.toBeNull();
  await page.getByLabel(sk.auth.codeLabel).fill(code!);
  await page.getByRole('button', { name: sk.auth.verify }).click();

  await expect(page).toHaveURL(/\/set-password/);
  await page.getByLabel(sk.setPassword.passwordLabel, { exact: true }).fill(password);
  await page.getByLabel(sk.setPassword.confirmLabel).fill(password);
  await page.getByRole('button', { name: sk.setPassword.save }).click();

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel(sk.onboarding.nameLabel).fill(name);
  await page.getByLabel(sk.onboarding.birthDateLabel).fill('1992-05-15');
  await page.locator('#consent-age-terms').check();
  await page.locator('#consent-sensitive').check();
  await page.getByRole('button', { name: sk.onboarding.submit }).click();

  await expect(page).toHaveURL(/\/onboarding\/kroky/);
  const steps = sk.onboarding.steps;
  for (const step of [steps.photo, steps.choices]) {
    await expect(page.getByRole('heading', { name: step.title })).toBeVisible();
    await page.getByRole('button', { name: steps.skip }).click();
  }
  await page.getByRole('button', { name: steps.location.allow }).click();
  await expect(page).toHaveURL(/\/discover$/);
}

async function openFromDiscover(page: Page, name: string): Promise<void> {
  await page.goto('/discover');
  await page
    .getByRole('link', { name: openProfile(name) })
    .first()
    .click();
  await expect(page).toHaveURL(/\/discover\/.+/);
  await expect(page.getByRole('button', { name: sk.discovery.profile.message })).toBeVisible();
}

/** Okolie sa načítalo (poloha aj zoznam) a človek v ňom nie je. */
async function expectNotNearby(page: Page, name: string): Promise<void> {
  // Najprv preč zo stránky – inak by sme mohli zachytiť odpoveď ešte z predchádzajúceho Okolia.
  await page.goto('about:blank');
  const loaded = page.waitForResponse((r) => r.url().includes('/rpc/discover_nearby') && r.ok());
  await page.goto('/discover');
  expect(await (await loaded).text()).not.toContain(name);
  await expect(page.getByRole('link', { name: openProfile(name) })).toHaveCount(0);
}

async function sendMessage(page: Page, body: string): Promise<void> {
  await page.locator('#chat-message').fill(body);
  await page.getByRole('button', { name: sk.chat.send, exact: true }).click();
  await expect(page.locator('section').getByText(body)).toBeVisible();
}
