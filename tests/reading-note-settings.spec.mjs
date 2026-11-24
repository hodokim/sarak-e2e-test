import { expect, test } from '@playwright/test';

import { findRecord, openReadingGoal, openTestHome, readAllLists, removeBook, saveState, verifyOriginalRecords } from './reading-note.mjs';

const book = { goodsNo: 91909794, title: '초판본 데미안', publisher: '더스토리' };
test.describe.configure({ retries: 0 });
test.use({ actionTimeout: 10_000 });

test.beforeEach(async ({ page }) => {
  const account = process.env.SARAK_NOTE_ACCOUNT;
  expect(account ?? '', '로그인 계정의 사락 ID를 SARAK_NOTE_ACCOUNT에 지정하세요.').toMatch(/^[a-z\d_-]+$/i);
  await openTestHome(page, account);
});

async function inFreshSession({ browser, baseURL, storageState, viewport, locale }, check) {
  const context = await browser.newContext({ baseURL, storageState, viewport, locale });
  try {
    await check(await context.newPage());
  } finally {
    await context.close();
  }
}

test('NOTE-04 책을 선택한 읽기 상태에 저장하고 기존 목록으로 복구', async ({
  page, browser, baseURL, storageState, viewport, locale,
}) => {
  test.setTimeout(100_000);
  const session = { browser, baseURL, storageState, viewport, locale };
  const account = process.env.SARAK_NOTE_ACCOUNT;
  const baseline = await readAllLists(page, account);
  expect(Object.values(baseline).flat().some(record => record.goodsNo === book.goodsNo),
    '테스트할 책이 이미 등록된 계정에서는 실행을 중단합니다.').toBe(false);

  let noteId;
  try {
    await saveState(page, account, book, 'wish', 'read');
    await inFreshSession(session, async fresh => {
      const lists = await readAllLists(fresh, account);
      noteId = findRecord(lists, book, 'read');
      verifyOriginalRecords(lists, baseline, [book]);
    });
  } finally {
    if (noteId) await removeBook(page, account, book, noteId, baseline);
    await inFreshSession(session, async fresh => verifyOriginalRecords(await readAllLists(fresh, account), baseline));
  }
});

async function openGoal(page, account) {
  await openTestHome(page, account);
  return openReadingGoal(page);
}

async function setGoal(goal, value) {
  await goal.input.fill(value);
  await goal.dialog.getByRole('button', { name: '확인', exact: true }).click();
  await expect(goal.dialog).toBeHidden();
}

test('NOTE-06 연간 독서 목표 저장·재조회 및 기존 권수 복구', async ({
  page, browser, baseURL, storageState, viewport, locale,
}) => {
  test.setTimeout(100_000);
  const session = { browser, baseURL, storageState, viewport, locale };
  const account = process.env.SARAK_NOTE_ACCOUNT;
  const original = await openGoal(page, account);
  test.skip(!original.configured, '미설정으로 복구하는 기능을 확인할 수 없어 기존 목표가 있는 계정에서만 실행합니다.');
  expect(original.value).toMatch(/^\d+$/);
  const target = String(Number(original.value) === 1000 ? 999 : Number(original.value) + 1);

  try {
    await setGoal(original, target);
    await inFreshSession(session, async fresh => {
      const saved = await openGoal(fresh, account);
      expect(saved.configured).toBe(true);
      await expect(saved.input).toHaveValue(target);
      console.log(`저장한 목표 ${target}권을 새 세션에서 확인했습니다.`);
    });
  } finally {
    const current = await openGoal(page, account);
    expect([original.value, target], '다른 변경으로 목표가 바뀌면 덮어쓰지 않습니다.').toContain(current.value);
    if (current.value === target) await setGoal(current, original.value);
    await inFreshSession(session, async fresh => {
      const restored = await openGoal(fresh, account);
      expect(restored.configured).toBe(true);
      await expect(restored.input).toHaveValue(original.value);
      console.log(`기존 ${original.value}권으로 복구했습니다.`);
    });
  }
});

const filterBooks = [
  book,
  { goodsNo: 117014613, title: '세이노의 가르침', publisher: '데이원' },
];

test('NOTE-10 임시 도서로 분야 필터 검증 후 기존 목록 복구', async ({
  page, browser, baseURL, storageState, viewport, locale,
}) => {
  test.setTimeout(process.env.CI ? 300_000 : 150_000);
  const account = process.env.SARAK_NOTE_ACCOUNT;
  const session = { browser, baseURL, storageState, viewport, locale };
  const baseline = await readAllLists(page, account);
  for (const fixture of filterBooks) {
    expect(Object.values(baseline).flat().some(record => record.goodsNo === fixture.goodsNo),
      fixture.title + '이 이미 등록되어 있어 실행을 중단합니다.').toBe(false);
  }

  const created = new Map();
  try {
    let lists = baseline;
    for (const fixture of filterBooks) {
      await saveState(page, account, fixture, 'wish', 'wish');
      lists = await readAllLists(page, account);
      created.set(fixture, findRecord(lists, fixture, 'wish'));
      verifyOriginalRecords(lists, baseline, filterBooks);
    }
    const categories = filterBooks.map(fixture =>
      lists.wish.find(record => record.goodsNo === fixture.goodsNo)?.category);
    expect(categories.every(Boolean), '임시 책 두 권의 분야 확인').toBe(true);
    expect(new Set(categories).size, '임시 책 두 권이 서로 다른 분야여야 합니다.').toBe(2);
    for (const category of categories) {
      await verifyCategoryFilter(page, lists.wish, category);
    }
  } finally {
    for (const [fixture, noteId] of created) {
      await removeBook(page, account, fixture, noteId, baseline, filterBooks);
    }
    await inFreshSession(session, async fresh => {
      const restored = await readAllLists(fresh, account);
      verifyOriginalRecords(restored, baseline);
      console.log(`임시 기록 정리 확인 · 기존 완독 ${restored.read.length}권 · 읽고 싶은 책 ${restored.wish.length}권`);
    });
  }
});

async function verifyCategoryFilter(page, unfiltered, category) {
  const panel = page.locator('.filterSetup.on');
  const apply = panel.getByRole('button', { name: '조회하기', exact: true });
  const open = () => page.getByText('필터', { exact: true }).filter({ visible: true }).first().click();
  const display = async records => {
    const expected = records.map(record => record.goodsNo).sort();
    await expect(page.getByRole('heading', { name: new Intl.NumberFormat('ko-KR').format(records.length) + '권', exact: true })).toBeVisible();
    await expect.poll(() => page.locator('.bookList > li img[alt="책 표지"]').evaluateAll(images =>
      images.map(image => Number(image.getAttribute('src')?.match(/\/Goods\/(\d+)\//i)?.[1])).sort())).toEqual(expected);
  };
  await open();
  const option = panel.locator('li').filter({ has: page.getByText(category, { exact: true }) }).filter({ has: page.locator('.baseCheckBox') });
  await expect(option).toHaveCount(1);

  try {
    await option.locator('.baseCheckBox label').click();
    await expect(option.locator('input[type=checkbox]')).toBeChecked();
    await apply.click();
    await expect(apply).toBeHidden();
    await display(unfiltered.filter(record => record.category === category));
    console.log(category + ' 분야의 도서만 표시됨');
  } finally {
    if (!(await apply.isVisible())) await open();
    await panel.getByRole('button', { name: '초기화', exact: true }).click();
    await apply.click();
    await expect(apply).toBeHidden();
    await display(unfiltered);
  }
}
