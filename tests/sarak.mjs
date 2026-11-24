import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';

export const book = { title: '데미안', author: '헤르만 헤세', publisher: '민음사' };

const screenMap = JSON.parse(readFileSync(new URL('../screens.json', import.meta.url), 'utf8'));

export function screenTest(testId) {
  const screens = screenMap.screens.filter(screen => screen.testIds?.includes(testId));
  if (screens.length === 0) throw new Error(`화면지도에 연결된 화면이 없습니다. ${testId}`);
  return {
    tag: screens.map(screen => `@${screen.id}`),
    annotation: screens.map(screen => ({ type: '화면 ID', description: screen.id })),
  };
}

export async function openSarakHome(page, navigationOptions) {
  const badgeIntro = page.locator('#popBadgeIntro');
  await page.addLocatorHandler(badgeIntro, () => badgeIntro.getByRole('button', { name: '닫기', exact: true }).click());
  const intro = page.getByRole('button', { name: '시작하기', exact: true });
  await page.addLocatorHandler(intro, () => intro.click(), { times: 3 });
  await page.goto('/', navigationOptions);
  const menu = page.getByRole('button', { name: '전체 서비스', exact: true });
  await expect(menu).toBeVisible();
}

export async function openGuestMenu(page) {
  await openSarakHome(page);
  await page.getByRole('button', { name: '전체 서비스', exact: true }).click();
  return page.getByRole('button', { name: '로그인', exact: true });
}

export async function openYes24Login(page) {
  const login = await openGuestMenu(page);
  await login.click();
  await expect(page).toHaveURL(/^https:\/\/m\.yes24\.com\/Momo\/Templates\/FTLogin\.aspx(?:\?|$)/i);
  await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible();
}

export async function openMemberHome(page) {
  await openSarakHome(page);
  await expect(page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true }),
    '사락 로그인 상태가 필요합니다. npm run login으로 다시 로그인하세요.').toHaveAttribute('href', /^\/reading-note\/.+/);
}

export async function openSearch(page) {
  await page.getByRole('button', { name: '검색', exact: true }).click();
  await expect(page.getByRole('heading', { name: '통합 검색', exact: true })).toBeVisible();
  return page.getByRole('textbox', { name: '검색어를 입력해 주세요.' });
}

export async function searchBooks(page) {
  const input = await openSearch(page);
  await input.fill(book.title);
  await input.press('Enter');
  await expect(page.getByRole('button', { name: '도서', exact: true })).toBeVisible();
  const match = page.getByRole('listitem')
    .filter({ has: page.getByText(book.title, { exact: true }) })
    .filter({ hasText: new RegExp(`${book.author}.*${book.publisher}`) });
  await expect(match.first()).toBeVisible();
}

export async function openReadingNote(page) {
  const tutorialClose = page.locator('button.close07').and(page.getByRole('button', { name: '닫기', exact: true }));
  await page.addLocatorHandler(tutorialClose, () => tutorialClose.click());
  await page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true }).click();
  await expect(page.getByRole('heading', { name: '독서노트', exact: true })).toBeVisible();
}

export async function openAddBook(page) {
  await openReadingNote(page);
  await page.getByRole('banner').getByRole('button', { name: '책 추가', exact: true }).click();
  await expect(page.getByRole('heading', { name: '독서노트에 책 추가', exact: true })).toBeVisible();
  return page.getByRole('textbox', { name: '책 제목, 저자 이름 검색' });
}

export async function openBookClubs(page) {
  await page.getByRole('navigation').getByText('독서모임', { exact: true }).click();
  await expect(page.getByRole('heading', { name: '독서모임', exact: true, level: 1 })).toBeVisible();
  return page.locator('header').filter({ has: page.getByRole('heading', { name: '전체 모임', exact: true }) });
}

export async function openAllClubs(page) {
  const section = await openBookClubs(page);
  await section.getByText('더보기', { exact: true }).click();
  await expect(page.getByRole('heading', { name: '전체 모임', exact: true, level: 1 })).toBeVisible();
}

export async function openClubDetail(clubName) {
  await expect(clubName).toBeVisible();
  const name = await clubName.evaluate(title => [...title.childNodes]
    .filter(node => node.nodeName !== 'MARK').map(node => node.textContent).join('').trim());
  expect(name).not.toBe('');
  await clubName.click();
  await expect(clubName.page().getByRole('heading', { name, exact: true })).toBeVisible();
}

export async function openMySarak(page) {
  await page.getByRole('navigation').getByRole('link', { name: '나의 사락', exact: true }).click();
  await expect(page.getByRole('heading', { name: /님의 (사락|블로그)/ })).toBeVisible();
}

export async function verifyPostTab(page) {
  const posts = page.getByRole('button', { name: '포스트', exact: true });
  await posts.click();
  const activeTab = page.locator('li.menu.active').filter({ has: posts });
  await expect(activeTab).toBeVisible();
  const section = page.locator('section').filter({ has: activeTab });
  const empty = section.getByRole('heading', { name: '포스트를 자유롭게 작성해보세요', exact: true });
  const entries = section.getByText('최근 업데이트 순', { exact: true });
  const count = section.getByRole('button', { name: /^전체 \([1-9][\d,]*\)$/ });
  const cards = section.locator('.blog.article.post > li')
    .filter({ has: page.locator('a.articleCont strong.h5') })
    .filter({ visible: true });
  await expect(empty.or(entries).or(count).or(cards.first()).filter({ visible: true }).first()).toBeVisible();
  if (await empty.isVisible() && !(await count.isVisible()) && !(await cards.first().isVisible())) {
    await expect(empty).toBeVisible();
    await expect(cards).toHaveCount(0);
    return '포스트 없음 · 빈 상태 안내';
  } else {
    const firstTitle = cards.first().locator('a.articleCont strong.h5');
    await expect(firstTitle).toBeVisible();
    await expect(firstTitle).toHaveText(/\S/);
    await expect(empty).toBeHidden();
    return '포스트 있음 · 카드와 제목';
  }
}
