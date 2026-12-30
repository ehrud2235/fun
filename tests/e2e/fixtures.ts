import { expect, test as base, type Page } from '@playwright/test';

/** 화면에서 오류가 하나라도 나면 실패한다. 글꼴은 바깥 서버에서 오므로 받지 않는다. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.location().url.includes('fonts.')) errors.push(m.text());
    });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
    await use(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

export const TALK = ['오늘 저녁 뭐 먹지?', '배달비가 음식값보다 비싸', '그냥 라면 끓일까?', '라면에 계란 넣어 말아?'];

export async function say(page: Page, text: string) {
  const answers = page.locator('.bubble.ai');
  const before = await answers.count();
  await page.getByRole('textbox', { name: /에게 할 말$/ }).fill(text);
  await page.getByRole('button', { name: '보내기' }).click();
  await expect(answers).toHaveCount(before + 1);
}

/** AI 를 만들고 이야기해서 지참물까지 받는다. 프로필 화면에서 끝난다. */
export async function raise(page: Page, name: string, talk = TALK) {
  await page.goto('/#new');
  await page.getByLabel('AI 이름').fill(name);
  await page.getByRole('button', { name: '등록하고 훈련실로' }).click();
  for (const text of talk) await say(page, text);
  // 좁은 화면에서는 입력칸 옆에도 같은 단추가 있다
  await page.getByRole('button', { name: '프로필과 지참물 만들기' }).first().click();
  await page.getByRole('link', { name: '프로필과 지참물 보기' }).first().click();
  await expect(page.getByRole('region', { name: '지참물신고서' })).toBeVisible();
}

/** 도착하는 대로 모두 펼치고 끝날 때까지 기다린다 */
export async function watchAll(page: Page) {
  const verdict = page.getByRole('link', { name: '판정 보기' });
  await expect(async () => {
    const skip = page.getByRole('button', { name: '끝까지 펼치기' });
    if (await skip.isVisible()) await skip.click({ timeout: 500 });
    await expect(verdict).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 10_000 });
}
