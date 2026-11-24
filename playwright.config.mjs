import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export const baseURL = 'https://sarak.yes24.com/';
export const memberState = fileURLToPath(new URL('./playwright/.auth/member.json', import.meta.url));
export const browserChannel = 'chrome';
const full = ['manual', 'session'].includes(process.env.SARAK_FULL_MODE);
const savedSession = process.env.SARAK_FULL_MODE === 'session';
const dependencies = full ? ['login-return'] : [];

export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: process.env.CI ? 20_000 : 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: process.env.PLAYWRIGHT_HTML_OUTPUT_DIR ?? 'playwright-report/default' }]],
  use: {
    ...devices['Desktop Chrome'],
    channel: browserChannel,
    viewport: { width: 447, height: 861 },
    locale: 'ko-KR',
    baseURL,
  },
  projects: [
    { name: 'public', testMatch: 'public.spec.mjs', dependencies, use: { trace: 'retain-on-failure' } },
    { name: 'member', testMatch: 'member*.spec.mjs', dependencies, use: { storageState: memberState } },
    ...(full || process.env.SARAK_RUN_LOGIN_RETURN === '1'
      ? [{ name: 'login-return', testMatch: 'login-return.spec.mjs',
        use: savedSession ? { storageState: memberState } : { headless: false } }]
      : []),
    ...(full || process.env.SARAK_RUN_NOTE_SETTINGS === '1'
      ? [{ name: 'note-settings', testMatch: 'reading-note-settings.spec.mjs', dependencies, use: { storageState: memberState } }]
      : []),
    ...(full || process.env.SARAK_RUN_LIFECYCLE === '1'
      ? [{ name: 'lifecycle', testMatch: 'lifecycle.spec.mjs', dependencies, use: { storageState: memberState } }]
      : []),
    ...(full || process.env.SARAK_RUN_NOTE_COMPLETION === '1'
      ? [{ name: 'note-completion', testMatch: 'reading-note-lifecycle.spec.mjs', dependencies, use: { storageState: memberState } }]
      : []),
    ...(full || process.env.SARAK_RUN_CLUB_CREATION === '1'
      ? [{ name: 'club-creation', testMatch: 'club-lifecycle.spec.mjs', dependencies, use: { storageState: memberState } }]
      : []),
  ],
});
