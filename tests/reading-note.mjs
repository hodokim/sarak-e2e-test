import { expect } from '@playwright/test';
import { openAddBook, openReadingNote, openSarakHome } from './sarak.mjs';

export async function openReadingGoal(page) {
  const nav = page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true });
  const path = await nav.getAttribute('href');
  const url = 'https://sarak-api.yes24.com/api24/v1' + path + '/goal';
  const [response] = await Promise.all([
    page.waitForResponse(res => res.request().method() === 'GET' && res.url().split('?')[0] === url),
    openReadingNote(page),
  ]);
  expect(response.ok(), '올해 독서 목표 응답').toBe(true);
  const body = (await response.text()).trim();
  const stored = body ? JSON.parse(body) : null;
  const trigger = stored
    ? page.getByRole('heading', { name: /독서 목표/ }).filter({ visible: true })
    : page.getByRole('button', { name: '설정하기', exact: true });
  await trigger.click();
  const dialog = page.locator('.baseModal')
    .filter({ has: page.getByRole('button', { name: '완독한 책 보기', exact: true }) })
    .filter({ visible: true });
  const input = dialog.getByRole('spinbutton');
  await expect(input).toBeEditable();
  if (stored) await expect(input).toHaveValue(String(stored.goalCount));
  return { configured: Boolean(stored), dialog, input, value: await input.inputValue() };
}

const states = {
  reading: { label: '읽고있어요', empty: '읽고 있는 책을 등록해 보세요' },
  read: { label: '다 읽었어요', empty: '다 읽은 책을 등록해 보세요' },
  wish: { label: '읽고싶어요', empty: '읽고 싶은 책을 등록해 보세요' },
};
export async function openTestHome(page, account) {
  await openSarakHome(page, { waitUntil: 'domcontentloaded' });
  const note = page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true });
  await expect(note, '독서 기록 변경을 허용한 계정으로 로그인해야 합니다.').toHaveAttribute('href', '/reading-note/' + account);
}

function bookCover(page, book) {
  return page.locator(`img[src*="/Goods/${book.goodsNo}/"]`);
}

export async function readList(page, account, state) {
  const { label, empty } = states[state];
  const tab = page.getByRole('button', { name: label, exact: true });
  const url = new URL('/api24/v1/reading-note/' + account + '/' + state, 'https://sarak-api.yes24.com');
  const [response] = await Promise.all([
    page.waitForResponse(res => res.request().method() === 'GET' && res.url().split('?')[0] === url.href),
    tab.click(),
  ]);
  expect(response.ok(), label + ' 목록 응답 성공').toBe(true);
  const records = await response.json();
  expect(Array.isArray(records), label + ' 목록 데이터 형식').toBe(true);
  const goods = records.map(record => record.goodsNo).sort();

  await expect(page.locator('li.menu.active').filter({ has: tab })).toBeVisible();
  const heading = goods.length ? new Intl.NumberFormat('ko-KR').format(goods.length) + '권' : empty;
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  await expect.poll(() => page.locator('.bookList > li img[alt="책 표지"]').evaluateAll(images =>
    images.map(image => Number(image.getAttribute('src')?.match(/\/Goods\/(\d+)\//i)?.[1])).sort()),
  { message: label + ' 목록의 화면 표시가 서버 응답과 일치해야 합니다.' }).toEqual(goods);
  return records.map(record => ({
    goodsNo: record.goodsNo,
    noteId: record.readingNoteSeq,
    status: record.readingNoteReadingTypeCode,
    start: record.readingStartDate,
    end: record.readingEndDate,
    visibility: record.publicStatusCode,
    category: record.goodsCategoryName,
  }));
}

export async function readAllLists(page, account) {
  await openTestHome(page, account);
  await openReadingNote(page);
  const lists = {};
  for (const state of Object.keys(states)) {
    lists[state] = await readList(page, account, state);
  }
  return lists;
}

export function verifyOriginalRecords(lists, baseline, fixtures = []) {
  for (const state of Object.keys(states)) {
    const original = lists[state].filter(record => !fixtures.some(book => book.goodsNo === record.goodsNo));
    const ordered = records => [...records].sort((a, b) => a.noteId - b.noteId);
    expect(JSON.stringify(ordered(original)) === JSON.stringify(ordered(baseline[state])),
      states[state].label + ' 목록의 기존 기록과 상태·날짜·공개 설정이 유지돼야 합니다.').toBe(true);
  }
}

export async function saveState(page, account, book, previous, next) {
  await openTestHome(page, account);
  const search = await openAddBook(page);
  await search.fill(book.title);
  await search.press('Enter');
  const result = page.locator('li.listItem')
    .filter({ has: page.getByRole('heading', { name: book.title, exact: true }) })
    .filter({ hasText: book.publisher })
    .filter({ has: bookCover(page, book) });
  await expect(result).toHaveCount(1);
  const selector = result.locator('.baseSelect.post:not(.rating)');
  await expect(selector.locator('.text')).toHaveText(states[previous].label);
  await selector.locator('.arrow').click();
  await page.locator('ul.selectUl').filter({ visible: true }).getByText(states[next].label, { exact: true }).click();
  const dialog = page.getByRole('heading', { name: '독서노트에 담기', exact: true });
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: '저장', exact: true }).filter({ visible: true }).click();
  await expect(dialog).toBeHidden();
}

export function findRecord(lists, book, state) {
  const records = Object.values(lists).flat().filter(record => record.goodsNo === book.goodsNo);
  expect(records, book.title + '의 이번 실행 기록').toHaveLength(1);
  const [record] = records;
  expect(record.noteId).toBeGreaterThan(0);
  expect(lists[state]).toContain(record);
  return record.noteId;
}

export async function removeBook(page, account, book, noteId, baseline, fixtures = [book]) {
  const lists = await readAllLists(page, account);
  verifyOriginalRecords(lists, baseline, fixtures);
  const state = Object.keys(states).find(key => lists[key].some(record => record.noteId === noteId && record.goodsNo === book.goodsNo));
  if (!state && !Object.values(lists).flat().some(record => record.goodsNo === book.goodsNo)) return;
  expect(state, book.title + '의 이번 실행 기록과 삭제 대상이 일치해야 합니다.').toBeDefined();
  const records = await readList(page, account, state);
  expect(records.filter(record => record.goodsNo === book.goodsNo).map(record => record.noteId)).toEqual([noteId]);
  await page.getByRole('button', { name: '편집', exact: true }).click();
  const row = page.locator('.bookList > li')
    .filter({ has: page.getByRole('heading', { name: book.title, exact: true }) })
    .filter({ has: bookCover(page, book) });
  await expect(row).toHaveCount(1);
  await row.locator('button.bookEditIcon').click();
  const warning = page.getByRole('heading', { name: /도서를 삭제하면 작성한 밑줄/ });
  await expect(warning).toBeVisible();
  await page.locator('.baseModal').filter({ has: warning }).getByRole('button', { name: '삭제', exact: true }).click();
  await expect(warning).toBeHidden();
}

