import { test, expect } from '@playwright/test';
import { book, openAddBook, openAllClubs, openClubDetail, openMemberHome, openMySarak, screenTest, searchBooks } from './sarak.mjs';

test.beforeEach(async ({ page }) => {
  await openMemberHome(page);
});

test('COM-09 로그인 후 통합 검색에서 일치 도서 표시', async ({ page }) => {
  await searchBooks(page);
});

test('NOTE-02 독서노트 책 추가 화면과 제목·저자 입력란 표시', async ({ page }) => {
  await expect(await openAddBook(page)).toBeVisible();
});

test('NOTE-03 책 추가 화면에서 일치 도서 표시', async ({ page }) => {
  const input = await openAddBook(page);
  await input.fill(book.title);
  await input.press('Enter');
  const result = page.getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: book.title, exact: true }) })
    .filter({ hasText: book.author })
    .filter({ hasText: book.publisher });
  await expect(result.first()).toBeVisible();
});

const clubDetailTestId = 'CLUB-03';
test(`${clubDetailTestId} 선택한 모임의 이름과 소개 표시`, screenTest(clubDetailTestId), async ({ page }) => {
  await openAllClubs(page);
  const clubName = page.locator('ul.bookClubUl strong.title').filter({ visible: true }).first();
  await openClubDetail(clubName);
  await expect(page.getByRole('heading', { name: '모임 소개', exact: true })).toBeVisible();
});

test('MY-01 나의 사락 프로필과 독서 활동 표시', async ({ page }) => {
  await openMySarak(page);
  await expect(page.getByRole('link', { name: '읽고있어요 도서 목록으로 이동', exact: true })).toBeVisible();
});
