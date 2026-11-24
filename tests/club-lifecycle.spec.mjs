import { randomInt, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openBookClubs, openSarakHome } from './sarak.mjs';

const participatingPath = '/book-club/list/participating';
const clubApi = 'https://sarak-api.yes24.com/api24/v1/book-club/';
const intro = '사락 QA 확인용 임시 모임입니다.';

test.describe.configure({ retries: 0 });
test.use({ actionTimeout: 10_000, navigationTimeout: process.env.CI ? 35_000 : 15_000 });

async function participatingClubs(page) {
  const [response] = await Promise.all([
    page.waitForResponse(res => res.request().method() === 'GET' &&
      res.url().split('?')[0] === clubApi + 'participating-book-club-list', { timeout: 35_000 }),
    page.goto(participatingPath, { waitUntil: 'domcontentloaded' }),
  ]);
  expect(response.ok(), '참여 중인 모임 목록 응답').toBe(true);
  const clubs = await response.json();
  expect(Array.isArray(clubs)).toBe(true);
  await expect(page.getByRole('heading', { name: '참여 중인 모임', exact: true, level: 1 })).toBeVisible();
  const cards = page.locator('ul.bookClubUl strong.title').filter({ visible: true });
  await expect(cards).toHaveCount(clubs.length);
  return clubs;
}

async function openClubForm(page, account) {
  await openSarakHome(page, { waitUntil: 'domcontentloaded' });
  const noteLink = page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true });
  await expect(noteLink, '모임 개설을 허용한 계정으로 로그인해야 합니다.').toHaveAttribute('href', '/reading-note/' + account);
  await openBookClubs(page);
  const [draft] = await Promise.all([
    page.waitForResponse(res => res.request().method() === 'GET' &&
      res.url().split('?')[0] === clubApi + 'etc/temp-save-book-club-data'),
    page.getByRole('banner').getByRole('button', { name: '모임', exact: true }).click(),
  ]);
  expect(draft.status(), '계정에 작성 중인 모임 초안이 없어야 합니다.').toBe(204);
  const form = page.locator('.bookClubForm');
  await expect(form.getByText('모임을 만들어 볼까요?', { exact: true })).toBeVisible();
  return form;
}

async function fillPreview(page, account, title) {
  const form = await openClubForm(page, account);
  await form.getByRole('textbox', { name: /매주 토요일 고전 읽기 모임/ }).fill(title);
  await form.getByRole('textbox', { name: /누구와 무슨 책을 읽고/ }).fill(intro);
  await form.getByText('주제 추가', { exact: true }).click();
  await form.getByText('문학', { exact: true }).filter({ visible: true }).click();
  await form.getByRole('button', { name: '확인', exact: true }).click();
  await form.getByRole('button', { name: '비공개', exact: true }).click();
  await expect(form.getByText('비밀번호를 아는 사람만 가입할 수 있어요.', { exact: true })).toBeVisible();
  await form.locator('input[inputmode="numeric"][maxlength="4"]').fill(String(randomInt(1000, 10000)));
  await form.getByRole('button', { name: '다음', exact: true }).click();
  const submit = page.getByRole('button', { name: '완료', exact: true }).filter({ visible: true });
  await expect(submit).toBeEnabled();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  return submit;
}

test('CLUB-07 비공개 모임 개설·재조회·삭제', async ({
  page, browser, baseURL, storageState, viewport, locale,
}) => {
  test.setTimeout(process.env.CI ? 240_000 : 100_000);
  const account = process.env.SARAK_CLUB_ACCOUNT;
  expect(account ?? '', '실행을 허용한 계정의 사락 ID를 SARAK_CLUB_ACCOUNT에 지정하세요.').toMatch(/^[a-z\d_-]+$/i);
  const title = '사락 QA 임시 모임 ' + randomUUID().slice(0, 8);
  const initial = await participatingClubs(page);
  expect(initial.some(club => club.name === title)).toBe(false);
  const initialIds = initial.map(club => club.uid).sort();
  const submit = await fillPreview(page, account, title);
  let clubPath;

  try {
    await test.step('비공개 모임을 개설하고 참여 중인 모임에서 다시 열기', async () => {
      console.log('등록 대상: ' + title);
      await submit.click();
      const notice = page.getByRole('heading', { name: '모임 생성 전 확인해 주세요.', exact: true });
      await expect(notice).toBeVisible();
      await page.locator('.baseModal').filter({ has: notice }).getByRole('button', { name: '확인', exact: true }).click();
      const listPage = await page.context().newPage();
      try {
        let clubs;
        await expect.poll(async () => {
          clubs = await participatingClubs(listPage);
          return clubs.filter(club => club.name === title).length;
        }, { message: '개설한 모임이 참여 목록에 등록돼야 합니다.' }).toBe(1);
        const created = clubs.find(club => club.name === title);
        clubPath = '/book-club/' + created.uid;
        expect(clubs.filter(club => club.uid !== created.uid).map(club => club.uid).sort()).toEqual(initialIds);
        await listPage.locator('ul.bookClubUl').getByText(title, { exact: true }).click();
        await expect(listPage).toHaveURL(new URL(clubPath, baseURL).href);
        await expect(listPage.getByRole('heading', { name: title, exact: true })).toBeVisible();
        await expect(listPage.locator('.icon-club-lock').filter({ visible: true })).toBeVisible();
      } finally {
        await listPage.close();
      }
    });
  } finally {
    await test.step('이번 실행이 만든 모임만 삭제', async () => {
      const clubs = await participatingClubs(page);
      const match = clubs.filter(club => club.name === title);
      if (match.length === 0 && !clubPath) return;
      expect(match).toHaveLength(1);
      const path = '/book-club/' + match[0].uid;
      expect(initialIds.includes(match[0].uid)).toBe(false);
      if (clubPath) expect(path).toBe(clubPath);
      clubPath = path;
      await page.locator('ul.bookClubUl').getByText(title, { exact: true }).click();
      await expect(page).toHaveURL(new URL(clubPath, baseURL).href);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(page.getByText(intro, { exact: true })).toBeVisible();
      await page.getByRole('banner').getByRole('button', { name: '더보기', exact: true }).click();
      await page.getByRole('button', { name: '삭제하기', exact: true }).click();
      const dialog = page.locator('.baseModal').filter({ hasText: /삭제/ }).filter({ visible: true });
      const confirm = dialog.getByRole('button', { name: /^(삭제|확인|삭제하기)$/ });
      await expect(confirm).toBeVisible();
      await confirm.click();
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeHidden();
    });
    await test.step('새 세션에서 기존 모임과 삭제된 상세 주소 확인', async () => {
      if (!clubPath) return;
      const fresh = await browser.newContext({ baseURL, storageState, viewport, locale });
      try {
        const verify = await fresh.newPage();
        const clubs = await participatingClubs(verify);
        expect(clubs.map(club => club.uid).sort()).toEqual(initialIds);
        await expect(verify.locator('ul.bookClubUl').getByText(title, { exact: true })).toHaveCount(0);
        const [detailResponse] = await Promise.all([
          verify.waitForResponse(res => res.request().method() === 'GET' &&
            res.url().split('?')[0] === clubApi + clubPath.split('/').at(-1)),
          verify.goto(clubPath, { waitUntil: 'domcontentloaded' }),
        ]);
        expect(detailResponse.ok(), '삭제된 모임의 상태 응답').toBe(true);
        const detail = await detailResponse.json();
        expect(detail.uid).toBe(clubPath.split('/').at(-1));
        expect(detail.deleteYn, '이번 실행의 모임이 삭제 상태여야 합니다.').toBe(true);
        await expect(verify.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
      } finally {
        await fresh.close();
      }
    });
  }
});
