import { chromium, expect } from '@playwright/test';
import { performance } from 'node:perf_hooks';
import { baseURL, browserChannel, memberState } from '../playwright.config.mjs';
import { openReadingNote } from '../tests/sarak.mjs';

const account = process.env.SARAK_TEST_ACCOUNT ?? 'bahakk';
const api = 'https://sarak-api.yes24.com/api24/v1/';
const samples = 3;
const timeout = 55_000;
const ms = (start, end = performance.now()) => Math.max(0, Math.round(end - start));
const browser = await chromium.launch({ channel: browserChannel });

async function measureList(page, apiPath, action, checkView) {
  const expected = api + apiPath;
  const target = request => request.method() === 'GET' && request.url().split('?')[0] === expected;
  let requested;
  let received;
  const onRequest = request => { if (target(request)) requested ??= performance.now(); };
  const onResponse = response => { if (target(response.request())) received ??= performance.now(); };
  page.on('request', onRequest);
  page.on('response', onResponse);
  const start = performance.now();
  try {
    const [response] = await Promise.all([
      page.waitForResponse(res => target(res.request()), { timeout }),
      action(),
    ]);
    expect(response.ok()).toBe(true);
    const records = await response.json();
    expect(Array.isArray(records)).toBe(true);
    const bodyReady = performance.now();
    await checkView(records);
    const viewReady = performance.now();
    return {
      actionToRequest: ms(start, requested),
      requestToHeaders: ms(requested, received),
      headersToBody: ms(received, bodyReady),
      bodyToViewCheck: ms(bodyReady, viewReady),
      actionToView: ms(start, viewReady),
      records: records.length,
    };
  } finally {
    page.off('request', onRequest);
    page.off('response', onResponse);
  }
}

async function measure() {
  const context = await browser.newContext({
    baseURL, storageState: memberState, locale: 'ko-KR', viewport: { width: 447, height: 861 },
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    const intro = page.getByRole('button', { name: '시작하기', exact: true });
    const badge = page.locator('#popBadgeIntro');
    await page.addLocatorHandler(intro, () => intro.click(), { times: 3 });
    await page.addLocatorHandler(badge, () => badge.getByRole('button', { name: '닫기', exact: true }).click());
    const start = performance.now();
    const document = await page.goto('/', { waitUntil: 'domcontentloaded', timeout });
    const dom = performance.now();
    expect(document?.ok()).toBe(true);
    await expect(page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true }))
      .toHaveAttribute('href', '/reading-note/' + account, { timeout });
    const home = { domContentLoaded: ms(start, dom), memberMenu: ms(start) };
    await openReadingNote(page);
    const note = await measureList(page, `reading-note/${account}/wish`,
      () => page.getByRole('button', { name: '읽고싶어요', exact: true }).click(),
      async records => {
        const covers = page.locator('.bookList > li img[alt="책 표지"]');
        await expect(covers).toHaveCount(records.length, { timeout });
        const heading = records.length
          ? records.length.toLocaleString('ko-KR') + '권'
          : '읽고 싶은 책을 등록해 보세요';
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible({ timeout });
      });
    const club = await measureList(page, 'book-club/participating-book-club-list',
      () => page.goto('/book-club/list/participating', { waitUntil: 'commit', timeout }),
      async records => {
        await expect(page.getByRole('heading', { name: '참여 중인 모임', exact: true, level: 1 })).toBeVisible({ timeout });
        await expect(page.locator('ul.bookClubUl strong.title').filter({ visible: true })).toHaveCount(records.length, { timeout });
        if (!records.length) {
          await expect(page.getByRole('heading', { name: '참여 중인 모임이 없어요', exact: true })).toBeVisible({ timeout });
        }
      });
    return { home, note, club };
  } finally {
    await context.close();
  }
}

try {
  console.log('SARAK_TIMING_ENV ' + JSON.stringify({ os: process.platform, chrome: browser.version(), headless: true, samples }));
  for (let sample = 1; sample <= samples; sample++) {
    console.log('SARAK_TIMING ' + JSON.stringify({ sample, ...await measure() }));
  }
} finally {
  await browser.close();
}
