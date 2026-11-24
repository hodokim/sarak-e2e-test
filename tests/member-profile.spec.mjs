import { expect, test } from '@playwright/test';
import { openMemberHome, openMySarak } from './sarak.mjs';

test.beforeEach(async ({ page }) => {
  await openMemberHome(page);
  await openMySarak(page);
});

test('MY-05 획득한 배지와 아직 획득하지 않은 배지 표시', async ({ page }) => {
  await page.locator('dl.status a[href="/my-sarak/Badge"]').click();
  await expect(page.getByRole('heading', { name: '배지', exact: true })).toBeVisible();
  await expect(page.getByText('첫 만남 배지', { exact: true })).toBeVisible();
  await expect(page.locator('figure.badge span.fit.off img').first()).toBeVisible();
  await expect(page.locator('figure.badge span.fit:not(.off) img').first()).toBeVisible();
});

test('MY-06 별점을 남긴 도서 목록과 점수 분포 표시', async ({ page }) => {
  await page.locator('dl.status a[href$="/star-rated"]').click();
  await expect(page.getByRole('heading', { name: '내 별점', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^별점 도서 [1-9][\d,]*권$/ })).toBeVisible();
  await expect(page.locator('.myBook figure').first()).toBeVisible();
  const graph = page.locator('.starRateGraph');
  await expect(graph).toBeVisible();
  await expect(graph.getByRole('listitem')).toHaveCount(5);
});

test('MY-07 MY 메뉴에 배지·독서 통계·방문 통계 표시', async ({ page }) => {
  const settings = page.getByRole('banner').getByText('내 설정', { exact: true });
  await settings.click();
  await expect(page.getByRole('heading', { name: 'MY', exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: '나의 배지', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /독서 통계/ })).toBeVisible();
  await expect(page.getByText('나의 사락 방문 통계', { exact: true })).toBeVisible();
});

test('MY-08 가입 모임이 없는 계정의 참여 중인 모임 빈 상태 표시', async ({ page }) => {
  const profile = page.locator('dl.status');
  const destination = profile.locator('a[href="/book-club/list/participating"]')
    .or(profile.getByRole('link', { name: '독서모임 메인으로 이동', exact: true }));
  const [response] = await Promise.all([
    page.waitForResponse(res => res.request().method() === 'GET' &&
      res.url().split('?')[0] === 'https://sarak-api.yes24.com/api24/v1/book-club/participating-book-club-list'),
    destination.click(),
  ]);
  expect(response.ok(), '참여 중인 모임 목록 응답 성공').toBe(true);
  const clubs = await response.json();
  expect(Array.isArray(clubs), '참여 중인 모임 목록 데이터 형식').toBe(true);
  await expect(page.getByRole('heading', { name: '참여 중인 모임', exact: true, level: 1 })).toBeVisible();
  const cards = page.locator('ul.bookClubUl strong.title').filter({ visible: true });
  await expect(cards).toHaveCount(clubs.length);
  test.skip(clubs.length > 0, '참여 모임 빈 상태 검증에는 참여 중인 모임이 0개인 계정이 필요합니다.');
  await expect(page.getByRole('heading', { name: '참여 중인 모임이 없어요', exact: true })).toBeVisible();
});
