import { expect, test } from '@playwright/test';
import { openAllClubs, openBookClubs, openClubDetail, openMemberHome, screenTest } from './sarak.mjs';

test.beforeEach(async ({ page }) => {
  await openMemberHome(page);
});

const clubSignupTestId = 'CLUB-04';
test(`${clubSignupTestId} 모집 중인 모임 상세의 가입 신청 버튼 표시`, screenTest(clubSignupTestId), async ({ page }) => {
  await openAllClubs(page);
  const club = page.locator('ul.bookClubUl > li').filter({ hasNotText: '마감' })
    .locator('strong.title').filter({ visible: true }).first();
  await openClubDetail(club);
  await expect(page.getByRole('button', { name: /^가입 신청/ })).toBeVisible();
});

test('CLUB-05 모임 중인 도서와 연결된 모임 표시', async ({ page }) => {
  await openBookClubs(page);
  const heading = page.getByRole('heading', { name: '모임 중인 도서', exact: true });
  await page.locator('header').filter({ has: heading }).getByText('더보기', { exact: true }).click();
  await expect(page.getByRole('heading', { name: '모임 중인 도서', exact: true, level: 1 })).toBeVisible();
  const firstBook = page.locator('ol.bookInClub > li').first();
  await expect(firstBook.locator('strong.h5.st01.em01:not(.em02)').first()).toHaveText(/\S/);
  await expect(firstBook.locator('strong.h5.em02').first()).toHaveText(/\S/);
  await expect(firstBook.getByRole('img', { name: '모임 대표사진', exact: true }).first()).toBeVisible();
});

test('CLUB-06 모임 개설 첫 화면의 기본 입력 항목 표시', async ({ page }) => {
  await openBookClubs(page);
  await page.getByRole('banner').getByRole('button', { name: '모임', exact: true }).click();
  await expect(page.getByText('모임을 만들어 볼까요?', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /매주 토요일 고전 읽기 모임/ })).toBeEditable();
  await expect(page.getByText('주제 추가', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /누구와 무슨 책을 읽고/ })).toBeEditable();
  await expect(page.getByRole('heading', { name: '몇 명까지 모집할까요?', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '공개', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '비공개', exact: true })).toBeVisible();
});
