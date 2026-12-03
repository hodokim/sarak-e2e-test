import { expect, test } from '@playwright/test';
import { readList } from './reading-note.mjs';
import { openMemberHome, openReadingNote } from './sarak.mjs';

test('NOTE-12 공개 독서노트의 목록·상세 표식과 설정이 재조회 후에도 일치', async ({ page }) => {
  test.setTimeout(120_000);
  await openMemberHome(page);
  await openReadingNote(page);
  const listUrl = page.url();
  const account = new URL(listUrl).pathname.split('/')[2];
  let fixture;
  for (const state of ['read', 'wish', 'reading']) {
    const records = await readList(page, account, state);
    const record = records.find(item => item.noteId > 0 && item.visibility === 1);
    if (record) {
      fixture = { ...record, state };
      break;
    }
  }
  test.skip(!fixture, '세 목록에 공개로 저장된 독서노트가 없습니다.');

  const card = page.locator('.bookList > li').filter({
    has: page.locator(`img[src*="/Goods/${fixture.goodsNo}/" i]`),
  });
  const cardTitle = card.locator('strong.h3');
  const detailTitle = page.locator('.readingNoteInfo h4.title');
  const title = (await cardTitle.innerText()).replace(/^비공개\s*/, '').trim();
  expect(title).toBeTruthy();

  async function checkDetail() {
    await expect(detailTitle).toContainText(title);
    await expect.soft(detailTitle.locator('i.lock04'), '상세 제목의 비공개 표식').toBeHidden();
    await page.locator('.headerSide').getByRole('button', { name: '더보기', exact: true }).click();
    const setting = page.locator('.popSettingBox:visible').getByRole('heading', { name: /공개 상태/ });
    await expect(setting).toBeVisible();
    await expect(setting.locator('input[type=checkbox]'), '설정의 공개 상태 스위치').toBeChecked();
  }

  await test.step('목록에서 공개 노트를 열고 상세의 설정과 대조', async () => {
    await expect.soft(cardTitle.locator('i.lock04'), '목록 제목의 비공개 표식').toBeHidden();
    await cardTitle.click();
    await checkDetail();
  });
  const detailPath = new URL(page.url()).pathname;
  await test.step('상세 화면을 새로고침하고 다시 확인', async () => {
    await page.goto(detailPath);
    await checkDetail();
  });
  await test.step('목록을 다시 열어 같은 책의 표식을 확인', async () => {
    await page.goto(listUrl);
    const records = await readList(page, account, fixture.state);
    expect(records.find(item => item.noteId === fixture.noteId)?.visibility).toBe(1);
    await expect(cardTitle).toContainText(title);
    await expect(cardTitle.locator('i.lock04'), '재조회한 목록 제목의 비공개 표식').toBeHidden();
  });
});
