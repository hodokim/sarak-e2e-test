import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { memberState } from '../playwright.config.mjs';

const id = process.env.SARAK_LOGIN_ID;
const password = process.env.SARAK_LOGIN_PASSWORD;
const account = process.env.SARAK_TEST_ACCOUNT ?? 'bahakk';
const home = 'https://sarak.yes24.com';

if (!id || !password) {
  console.error('로그인에 필요한 GitHub Actions Secrets 두 개를 확인하세요.');
  process.exit(1);
}

let browser;
let stage = 'Chrome 실행';
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 447, height: 861 }, locale: 'ko-KR' });
  page.setDefaultTimeout(12_000);
  stage = '예스24 로그인 화면 열기';
  const login = new URL('https://m.yes24.com/Momo/Templates/FTLogin.aspx');
  login.searchParams.set('ReturnURL', home + '/login/return?url=/');
  await page.goto(login.href, { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(url => url.origin === login.origin && url.pathname === login.pathname);
  const input = page.locator('#SMemberID');
  const pass = page.locator('#SMemberPassword');
  const submit = page.getByRole('button', { name: '로그인', exact: true });
  await expect(input).toBeEditable();
  await expect(pass).toBeEditable();
  stage = '예스24 로그인 제출과 사락 복귀';
  await input.fill(id);
  await pass.fill(password);
  await Promise.all([
    page.waitForURL(url => url.origin === home && ['/', '/on-boarding'].includes(url.pathname), { timeout: 30_000 }),
    submit.click(),
  ]);
  stage = '사락 홈과 회원 계정 확인';
  const intro = page.getByRole('button', { name: '시작하기', exact: true });
  await page.addLocatorHandler(intro, () => intro.click(), { times: 3 });
  const badge = page.locator('#popBadgeIntro');
  await page.addLocatorHandler(badge, () => badge.getByRole('button', { name: '닫기', exact: true }).click());
  const readingNote = page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true });
  await expect(readingNote).toHaveAttribute('href', '/reading-note/' + account, { timeout: 20_000 });
  await expect(page).toHaveURL(home + '/');
  if (process.env.SARAK_SAVE_CLOUD_SESSION === '1') {
    stage = '검증한 회원 세션 저장';
    await mkdir(dirname(memberState), { recursive: true, mode: 0o700 });
    await writeFile(memberState, JSON.stringify(await page.context().storageState()), { mode: 0o600 });
  }
  console.log('COM-03 통과 · 예스24 로그인 후 사락 홈 복귀 및 회원 메뉴 확인');
} catch {
  // Playwright's raw call log can contain values passed to fill().
  console.error('클라우드 로그인 실패 단계: ' + stage);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
