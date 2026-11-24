import { expect, test } from '@playwright/test';
import { openGuestMenu, openSarakHome, openYes24Login, searchBooks } from './sarak.mjs';

test('COM-01 비로그인 전체 서비스 메뉴에 로그인 버튼 표시', async ({ page }) => {
  await expect(await openGuestMenu(page)).toBeVisible();
});

test('COM-02 예스24 회원 로그인 화면 진입', async ({ page }) => {
  await openYes24Login(page);
});

test('COM-09 비로그인 통합 검색에서 일치 도서 표시', async ({ page }) => {
  await openSarakHome(page);
  await searchBooks(page);
});
