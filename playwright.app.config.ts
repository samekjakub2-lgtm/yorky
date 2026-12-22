import { defineConfig, devices } from '@playwright/test';

import { requireLocalEnv } from './e2e-app/env';

// E2E prihlásenej časti proti lokálnemu Supabase (Docker). Spúšťaj cez `npm run test:e2e:app`,
// ktorý Supabase naštartuje a nastaví premenné. Proti inej než lokálnej databáze skončí chybou.
const env = requireLocalEnv();
const PORT = 3200;

export default defineConfig({
  testDir: './e2e-app',
  // Jeden scenár s dvoma účtami; opakovanie by zakrylo skutočné chyby Realtime a RLS.
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'sk-SK',
    permissions: ['geolocation'],
    // Bratislava, verejné súradnice námestia – žiadna skutočná poloha.
    geolocation: { latitude: 48.144, longitude: 17.109 },
    // Dáta sú vymyslené a databáza lokálna, snímka pri chybe preto nič neprezrádza.
    screenshot: 'only-on-failure',
    trace: 'off',
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/sign-in`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      SUPABASE_SECRET_KEY: env.secretKey,
      HEALTHCHECK_TOKEN: env.healthcheckToken,
      ERROR_WEBHOOK_URL: '',
    },
  },
});
