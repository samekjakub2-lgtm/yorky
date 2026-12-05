import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  // Mobile-first (CLAUDE.md, pravidlo 5): testujeme na telefóne; `*.desktop.spec.ts` overuje
  // rozloženie na širokej obrazovke (PC).
  projects: [
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'] },
      testIgnore: /\.desktop\.spec\.ts$/,
    },
    {
      name: 'desktop-chrome',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      testMatch: /\.desktop\.spec\.ts$/,
    },
  ],
  webServer: {
    // Predpokladá hotový `next build` (CI ho robí v predchádzajúcom kroku).
    command: `npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
