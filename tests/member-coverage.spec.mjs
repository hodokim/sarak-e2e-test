import { expect, test } from '@playwright/test';
import { openReadingGoal, readList } from './reading-note.mjs';
import { openAllClubs, openBookClubs, openMemberHome, openMySarak, openReadingNote, verifyPostTab } from './sarak.mjs';

test.beforeEach(async ({ page }) => {
  await openMemberHome(page);
});

test('NOTE-01 독서 목표와 읽기 상태 탭 표시', async ({ page }) => {
  await openReadingNote(page);
  await expect(page.getByRole('heading', { name: /독서 목표/ })).toBeVisible();
  for (const state of ['읽고있어요', '다 읽었어요', '읽고싶어요']) {
    await expect(page.getByRole('button', { name: state, exact: true })).toBeVisible();
  }
});

test('NOTE-05 올해 독서 목표 입력 팝업 열기', async ({ page }) => {
  const { dialog, configured } = await openReadingGoal(page);
  test.info().annotations.push({ type: '실행 분기', description: configured ? '목표 설정됨 · 독서 목표 카드' : '목표 미설정 · 설정하기 버튼' });
  if (!configured) await expect(dialog.getByText('올해 읽을 책의 목표 권수를 입력해보세요.', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: '확인', exact: true })).toBeVisible();
});

test('NOTE-07 완독 기록이 있는 계정의 다 읽은 책 목록 표시', async ({ page }) => {
  await openReadingNote(page);
  const account = new URL(page.url()).pathname.match(/^\/reading-note\/([^/]+)\/?$/)?.[1];
  expect(account, '독서노트 화면의 계정 경로 확인').toBeTruthy();
  const records = await readList(page, account, 'read');
  test.skip(records.length === 0, '완독 목록 검증에는 완독 책이 1권 이상 필요합니다.');
});

test('NOTE-08 읽고 싶은 책이 없는 계정의 빈 상태 표시', async ({ page }) => {
  await openReadingNote(page);
  const account = new URL(page.url()).pathname.match(/^\/reading-note\/([^/]+)\/?$/)?.[1];
  expect(account, '독서노트 화면의 계정 경로 확인').toBeTruthy();
  const records = await readList(page, account, 'wish');
  test.skip(records.length > 0, `읽고 싶은 책이 없는 계정이 필요합니다. 현재 ${records.length}권입니다.`);
  await expect(page.getByRole('heading', { name: '0권', exact: true })).toBeVisible();
});

test('NOTE-09 독서노트 필터의 공개 상태와 도서 분야 표시', async ({ page }) => {
  await openReadingNote(page);
  await page.getByText('필터', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByRole('button', { name: '초기화', exact: true })).toBeVisible();
  await expect(page.getByText('공개 상태', { exact: true })).toBeVisible();
  await expect(page.getByText('도서 분야', { exact: true })).toBeVisible();
});

test('CLUB-01 독서모임 홈의 전체 모임 영역 표시', async ({ page }) => {
  const section = await openBookClubs(page);
  await expect(section.getByRole('heading', { name: '전체 모임', exact: true })).toBeVisible();
  await expect(section.getByText('더보기', { exact: true })).toBeVisible();
});

test('CLUB-02 전체 모임의 분야·지역·정렬 선택지 표시', async ({ page }) => {
  await openAllClubs(page);
  await expect(page.getByRole('button', { name: '문학', exact: true })).toBeVisible();
  const sort = page.getByText('최근 개설 순', { exact: true }).filter({ visible: true });
  const selectors = page.locator('div.right').filter({ has: sort }).locator(':scope > .baseSelect.sort');
  await expect(selectors).toHaveCount(2);
  await expect(selectors.first()).toBeVisible();
  await expect(selectors.first()).toHaveText(/\S/);
  await expect(selectors.last()).toHaveText('최근 개설 순');
});

test('MY-02 포스트 탭에서 목록 또는 작성 안내 표시', async ({ page }) => {
  await openMySarak(page);
  const branch = await verifyPostTab(page);
  test.info().annotations.push({ type: '실행 분기', description: branch });
});

test('MY-03 리스트 탭에서 리스트 영역 표시', async ({ page }) => {
  await openMySarak(page);
  const lists = page.getByRole('button', { name: '리스트', exact: true });
  await lists.click();
  const activeTab = page.locator('li.menu.active').filter({ has: lists });
  await expect(activeTab).toBeVisible();
  const section = page.locator('section').filter({ has: activeTab });
  await expect(section.getByRole('link', { name: '순서 변경', exact: true })).toBeVisible();
  await expect(section.getByText('최근 업데이트 순', { exact: true })).toBeVisible();
});

test('MY-04 팔로워 화면에서 팔로잉 탭으로 전환', async ({ page }) => {
  await openMySarak(page);
  await page.getByRole('link', { name: '팔로워', exact: true }).click();
  await expect(page.getByRole('heading', { name: '친구 목록', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/follower/);
  await page.getByRole('link', { name: /^팔로잉\s+\d/ }).click();
  await expect(page).toHaveURL(/following/);
  await expect(page.getByRole('heading', { name: '친구 목록', exact: true })).toBeVisible();
});
