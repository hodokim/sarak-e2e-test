import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openMemberHome, openMySarak } from './sarak.mjs';

const testBody = '사락 QA 확인용 기록입니다. 테스트 후 정리합니다.';

test.setTimeout(75_000);
test.use({ actionTimeout: 10_000 });

async function openWritingMenu(page, option) {
  await openMemberHome(page);
  await openMySarak(page);
  await page.getByRole('navigation').getByRole('button', { name: '글쓰기', exact: true }).click();
  await page.getByRole('button', { name: option, exact: true }).filter({ visible: true }).click();
}

async function openProfileTab(page, tabName) {
  await openMemberHome(page);
  await openMySarak(page);
  const tab = page.getByRole('button', { name: tabName, exact: true });
  await tab.click();
  await expect(page.locator('li.menu.active').filter({ has: tab })).toBeVisible();
}

function createdTitle(page, title) {
  return page.locator('strong').filter({ hasText: title }).filter({ visible: true });
}

async function checkCleanUp(page, tabName, title, originalCount) {
  await openProfileTab(page, tabName);
  await expect(page.getByRole('button', { name: originalCount, exact: true })).toBeVisible();
  await expect(createdTitle(page, title)).toHaveCount(0);
}

async function openOriginalList(page, tabName) {
  await openProfileTab(page, tabName);
  const listCount = page.getByRole('button', { name: /^전체 \([\d,]+\)$/ });
  await expect(listCount).toBeVisible();
  return (await listCount.innerText()).trim();
}

test('MY-10 비공개 리스트 등록·재조회·삭제', async ({ page }) => {
  const originalCount = await openOriginalList(page, '리스트');
  const title = `QA 리스트 ${randomUUID().slice(0, 8)}`;
  let submitted = false;
  try {
    await openWritingMenu(page, '리스트 만들기');
    await expect(page.getByRole('heading', { name: '리스트 만들기', exact: true })).toBeVisible();
    await page.getByRole('textbox', { name: '제목을 입력해 주세요.' }).fill(title);
    await page.getByRole('textbox', { name: '설명을 입력해 주세요.' }).fill(testBody);
    const privateSetting = page.getByRole('radio', { name: '비공개', exact: true });
    await page.getByText('비공개', { exact: true }).filter({ visible: true }).click();
    await expect(privateSetting).toBeChecked();
    console.log(`등록 대상: ${title}`);
    submitted = true;
    await page.getByRole('button', { name: '등록', exact: true }).click();
    await expect(page.getByRole('heading', { name: '리스트 만들기', exact: true })).toBeHidden();
    await openProfileTab(page, '리스트');
    await expect(createdTitle(page, title)).toHaveText(title);
  } finally {
    if (submitted) {
      await openProfileTab(page, '리스트');
      const item = createdTitle(page, title);
      await expect(item).toHaveText(title);
      await expect(item.locator('xpath=ancestor::li[1]')).toContainText(testBody);
      await item.click();
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await page.getByRole('banner').getByRole('button', { name: '더보기', exact: true }).click();
      await page.getByRole('button', { name: '삭제하기', exact: true }).click();
      const modal = page.locator('.popDeleteList');
      await expect(modal.getByRole('heading', { name: '리스트를 삭제할까요?', exact: true })).toBeVisible();
      await modal.getByRole('button', { name: '삭제', exact: true }).click();
      await expect(modal).toBeHidden();
      await checkCleanUp(page, '리스트', title, originalCount);
    }
  }
});

test('MY-09 포스트 등록·재조회·삭제', async ({ page }) => {
  const originalCount = await openOriginalList(page, '포스트');
  const title = `QA 포스트 ${randomUUID().slice(0, 8)}`;
  let submitted = false;
  try {
    await openWritingMenu(page, '포스트 쓰기');
    await page.getByRole('textbox', { name: '제목을 입력해 주세요.' }).fill(title);
    const editor = page.locator('.fr-element[contenteditable="true"]');
    await editor.fill(testBody);
    await expect(editor).toHaveText(testBody);
    console.log(`등록 대상: ${title}`);
    submitted = true;
    await page.getByRole('button', { name: '등록', exact: true }).click();
    const publishSettings = page.getByText('비공개', { exact: true }).filter({ visible: true });
    if (await publishSettings.count() === 1) {
      await publishSettings.click();
      await page.getByRole('button', { name: '등록', exact: true }).filter({ visible: true }).last().click();
    }
    await expect(editor).toBeHidden();
    await openProfileTab(page, '포스트');
    await expect(page.getByText(title, { exact: true }).filter({ visible: true })).toBeVisible();
  } finally {
    if (submitted) {
      await openProfileTab(page, '포스트');
      const item = page.getByText(title, { exact: true }).filter({ visible: true });
      await expect(item, `삭제 대상은 이번에 만든 '${title}'만 해당합니다.`).toBeVisible();
      await item.click();
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await page.getByRole('button', { name: '더보기', exact: true }).filter({ visible: true }).click();
      await page.getByRole('button', { name: /^(삭제하기|삭제)$/ }).filter({ visible: true }).click();
      const cancel = page.getByRole('button', { name: '취소', exact: true }).filter({ visible: true });
      const dialog = page.locator('.baseModal').filter({ has: cancel, hasText: /삭제/ }).filter({ visible: true });
      await dialog.getByRole('button', { name: /^(삭제|확인)$/ }).click();
      await expect(dialog).toBeHidden();
      await checkCleanUp(page, '포스트', title, originalCount);
    }
  }
});
