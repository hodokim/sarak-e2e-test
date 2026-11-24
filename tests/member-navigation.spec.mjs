import { expect, test } from '@playwright/test';
import { openBookClubs, openMemberHome, openSearch } from './sarak.mjs';

test.beforeEach(async ({ page }) => {
  await openMemberHome(page);
});

test('COM-04 로그인 후 전체 서비스 메뉴 표시', async ({ page }) => {
  await page.getByRole('button', { name: '전체 서비스', exact: true }).click();
  await expect(page.getByText('모아보기', { exact: true })).toBeVisible();
  await expect(page.getByText('공식 계정', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '로그아웃', exact: true })).toBeVisible();
});

test('COM-05 친구 화면의 팔로우 피드 또는 추천 안내 표시', async ({ page }) => {
  await page.getByRole('link', { name: '친구', exact: true }).click();
  await expect(page.getByRole('heading', { name: '친구', exact: true })).toBeVisible();
  await expect(page.getByText('추천 사용자', { exact: true })).toBeVisible();
});

test('COM-06 인기 화면에서 밑줄·리뷰·포스트 탭 전환', async ({ page }) => {
  await page.getByRole('link', { name: /^인기/ }).click();
  await expect(page.getByRole('heading', { name: '인기', exact: true, level: 1 })).toBeVisible();
  const tabs = page.locator('.tabmenu').filter({ has: page.getByRole('button', { name: '밑줄', exact: true }) });
  for (const name of ['리뷰', '포스트', '밑줄']) {
    const tab = tabs.getByRole('button', { name, exact: true });
    await tab.click();
    await expect(tab).toHaveClass(/\bon\b/);
  }
});

test('COM-07 알림 화면과 빈 상태 표시', async ({ page }) => {
  await page.getByRole('banner').getByRole('link', { name: /^알림/ }).click();
  await expect(page.getByRole('heading', { name: '알림', exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: '설정', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '새로운 알림이 없어요', exact: true })).toBeVisible();
});

test('COM-08 통합 검색 입력창 표시', async ({ page }) => {
  await expect(await openSearch(page)).toBeEditable();
});

test('COM-10 글쓰기 메뉴의 세 가지 옵션 표시', async ({ page }) => {
  await openBookClubs(page);
  await page.getByRole('navigation').getByRole('button', { name: '글쓰기', exact: true }).click();
  for (const name of ['리뷰 쓰기', '포스트 쓰기', '리스트 만들기']) {
    await expect(page.getByRole('button', { name, exact: true }).filter({ visible: true })).toBeVisible();
  }
});
