import { expect, test } from '@playwright/test';
import { findRecord, readAllLists, removeBook, saveState, verifyOriginalRecords } from './reading-note.mjs';

const control = { goodsNo: 117014613, title: '세이노의 가르침', publisher: '데이원' };
const trial = { goodsNo: 91909794, title: '초판본 데미안', publisher: '더스토리' };
const fixtures = [control, trial];

test.describe.configure({ retries: 0 });
test.use({ actionTimeout: 10_000 });

test('NOTE-11 완독 전환과 임시 책 정리 후 기존 기록 유지', async ({
  page, browser, baseURL, storageState, viewport, locale,
}) => {
  test.setTimeout(180_000);
  const account = process.env.SARAK_NOTE_ACCOUNT;
  expect(account ?? '', '실행을 허용한 계정의 사락 ID를 SARAK_NOTE_ACCOUNT에 지정하세요.').toMatch(/^[a-z\d_-]+$/i);

  const baseline = await readAllLists(page, account);
  for (const book of fixtures) {
    expect(Object.values(baseline).flat().some(record => record.goodsNo === book.goodsNo),
      book.title + '이 이미 독서노트에 등록되어 있습니다.').toBe(false);
  }
  const created = new Map();
  const freshCheck = async check => {
    const fresh = await browser.newContext({ baseURL, storageState, viewport, locale });
    try {
      const lists = await readAllLists(await fresh.newPage(), account);
      verifyOriginalRecords(lists, baseline, fixtures);
      await check(lists);
    } finally {
      await fresh.close();
    }
  };

  try {
    await test.step('기준 완독 책과 전환에 쓸 임시 책 등록', async () => {
      await saveState(page, account, control, 'wish', 'read');
      let lists = await readAllLists(page, account);
      created.set(control, findRecord(lists, control, 'read'));
      verifyOriginalRecords(lists, baseline, fixtures);
      await saveState(page, account, trial, 'wish', 'reading');
      lists = await readAllLists(page, account);
      created.set(trial, findRecord(lists, trial, 'reading'));
      verifyOriginalRecords(lists, baseline, fixtures);
    });
    await test.step('임시 책의 완독 전환과 기존 기록 확인', async () => {
      await saveState(page, account, trial, 'reading', 'read');
      const lists = await readAllLists(page, account);
      created.set(trial, findRecord(lists, trial, 'read'));
      verifyOriginalRecords(lists, baseline, fixtures);
      expect(findRecord(lists, control, 'read')).toBe(created.get(control));
    });
    await test.step('전환한 책만 삭제하고 새 세션에서 다른 완독 기록 유지 확인', async () => {
      await removeBook(page, account, trial, created.get(trial), baseline, fixtures);
      await freshCheck(lists => {
        expect(Object.values(lists).flat().some(record => record.goodsNo === trial.goodsNo)).toBe(false);
        expect(findRecord(lists, control, 'read')).toBe(created.get(control));
      });
      created.delete(trial);
    });
  } finally {
    await test.step('이번 실행에서 확인한 임시 기록 정리 후 초기 상태 재확인', async () => {
      for (const book of [trial, control]) {
        if (created.has(book)) await removeBook(page, account, book, created.get(book), baseline, fixtures);
      }
      await freshCheck(lists => {
        const remaining = fixtures.filter(book => Object.values(lists).flat().some(record => record.goodsNo === book.goodsNo));
        expect(remaining.map(book => book.title), '정리되지 않은 테스트용 도서').toEqual([]);
      });
    });
  }
});
