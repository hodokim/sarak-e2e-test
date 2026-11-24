import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { expect, test } from '@playwright/test';
import { memberState } from '../playwright.config.mjs';

test.describe.configure({ retries: 0 });
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

const savedSession = process.env.SARAK_FULL_MODE === 'session';
const cloudLogin = savedSession && process.env.SARAK_CLOUD_LOGIN_VERIFIED === '1';
const title = cloudLogin
  ? 'COM-03 예스24 자동 로그인 후 사락 회원 세션 확인'
  : savedSession
    ? 'COM-03 저장된 세션으로 사락 홈 접근 확인'
    : 'COM-03 직접 로그인 후 사락 홈 복귀 및 회원 세션 확인';

test(title, async ({ page, context, baseURL }) => {
  test.setTimeout(255_000);
  const sarak = new URL(baseURL);
  if (savedSession) {
    await page.goto(sarak.href, { waitUntil: 'domcontentloaded' });
  } else {
    const login = new URL('https://m.yes24.com/Momo/Templates/FTLogin.aspx');
    login.searchParams.set('ReturnURL', new URL('/login/return?url=/', sarak).href);
    await page.goto(login.href, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible();
    console.log('열린 Chrome 창에서 직접 로그인해 주세요. 사락 홈에 도착하면 자동으로 확인합니다.');
    await page.waitForURL(url => url.origin === sarak.origin && ['/', '/on-boarding'].includes(url.pathname),
      { timeout: 240_000 });
  }
  const intro = page.getByRole('button', { name: '시작하기', exact: true });
  await page.addLocatorHandler(intro, () => intro.click(), { times: 3 });
  const badge = page.locator('#popBadgeIntro');
  await page.addLocatorHandler(badge, () => badge.getByRole('button', { name: '닫기', exact: true }).click());
  const account = process.env.SARAK_FULL_MODE ? process.env.SARAK_NOTE_ACCOUNT : undefined;
  await expect(page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true }),
    savedSession ? '저장된 로그인 세션 또는 계정을 확인하세요. npm run login으로 갱신할 수 있습니다.' : undefined)
    .toHaveAttribute('href', account ? '/reading-note/' + account : /^\/reading-note\/.+/, { timeout: 20_000 });
  await expect(page).toHaveURL(url => url.origin === sarak.origin && url.pathname === '/');
  if (savedSession) {
    test.info().annotations.push({ type: '인증 방식', description: cloudLogin
      ? '이번 GitHub Actions 실행에서 검증한 자동 로그인과 홈 복귀 세션'
      : '저장 세션 재사용 · 신규 예스24 로그인 복귀 미실행' });
    return;
  }
  await mkdir(dirname(memberState), { recursive: true, mode: 0o700 });
  const pending = memberState + '.' + randomUUID();
  try {
    await writeFile(pending, JSON.stringify(await context.storageState()), { mode: 0o600, flag: 'wx' });
    await rename(pending, memberState);
  } finally {
    await rm(pending, { force: true });
  }
  console.log('홈 복귀와 로그인 상태 확인. 로컬 테스트 세션을 갱신했습니다.');
});
