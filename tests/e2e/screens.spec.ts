import type { Page } from '@playwright/test';
import { expect, raise, say, test, watchAll } from './fixtures';

/** 가로로 넘치는지, 누르는 곳이 44px 보다 낮은지 */
async function audit(page: Page) {
  await page.waitForTimeout(250);
  return page.evaluate(() => {
    const small = [...document.querySelectorAll<HTMLElement>('button, .button, select, textarea, summary, nav a, .brand, input, label:has(input[type=radio], input[type=checkbox])')]
      .filter((el) => el.checkVisibility() && !el.matches('input[type=radio], input[type=checkbox]') && el.offsetHeight < 44)
      .map((el) => `${el.tagName} ${el.offsetHeight}px ${el.textContent?.trim().slice(0, 20)}`);
    return { overflow: document.documentElement.scrollWidth - innerWidth, small };
  });
}
const fine = { overflow: 0, small: [] };

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ viewport: { width: 360, height: 740 }, colorScheme });
    const id = colorScheme === 'light' ? '[T-E2E-08]' : '[T-E2E-09]';
    test(`${id} 휴대전화 폭 ${colorScheme === 'light' ? '밝은' : '어두운'} 화면에서 모든 화면이 넘치지 않고 누르기 쉽다`, async ({ page }) => {
      await raise(page, '스무글자를꽉채운아주긴이름의라면박사님');
      expect(await audit(page)).toEqual(fine);
      await page.getByRole('button', { name: '선수 카드 보내기' }).click();
      expect(await audit(page)).toEqual(fine);
      const profile = page.url();
      for (const hash of ['', '#new', '#match', '#records', '#card', '#profile-snep', '#battle-show-verbal', '#result-show-verbal', profile.replace(/.*#profile/, '#train')]) {
        await page.goto(`/${hash}`);
        if (hash.startsWith('#battle')) await page.getByRole('button', { name: '끝까지 펼치기' }).click();
        expect(await audit(page), hash).toEqual(fine);
      }
      const [ink, desk] = await page.evaluate(() => {
        const { color, backgroundColor } = getComputedStyle(document.body);
        return [color, backgroundColor].map((c) => c.match(/\d+/g)!.slice(0, 3).reduce((sum, n) => sum + Number(n), 0));
      });
      expect(ink! > desk!).toBe(colorScheme === 'dark');
    });
  });
}

test('[T-E2E-10] 키보드만으로 AI를 만들고, 말을 걸고, 경기를 넘겨 본다', async ({ page }) => {
  await page.goto('/#new');
  await expect(page.getByLabel('AI 이름')).toBeFocused();
  await page.keyboard.type('라면박사');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '라면박사 훈련실' })).toBeVisible();
  const talk = page.getByRole('textbox', { name: '라면박사에게 할 말' });
  await expect(async () => {
    await page.keyboard.press('Tab');
    await expect(talk).toBeFocused({ timeout: 50 });
  }).toPass();
  await page.keyboard.type('계란 넣어 말아?');
  await page.keyboard.press('Enter');
  await expect(page.locator('.bubble.ai')).toHaveCount(1);

  await page.goto('/#battle-show-verbal');
  const next = page.getByRole('button', { name: '다음', exact: true });
  await next.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await expect(page.locator('.turn').nth(1)).toBeVisible();
  const outline = await next.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe('solid');
});

test('[T-E2E-11] 대결 중에 연결이 끊기면 이유를 보여 주고, 끝난 대사를 그대로 두고 이어 간다', async ({ page }) => {
  await page.route(
    '**/api/battle',
    async (route) => {
      const response = await route.fetch();
      const lines = (await response.text()).split('\n');
      const third = lines.findIndex((_, i) => lines.slice(0, i + 1).filter((l) => l.includes('"type":"turn"')).length === 3);
      await route.fulfill({ response, body: `${lines.slice(0, third + 1).join('\n')}\n` });
    },
    { times: 1 },
  );
  await page.goto('/#match');
  await page.locator('.chip').first().click();
  await page.getByRole('button', { name: '접수하고 대결 시작' }).click();
  await page.getByRole('button', { name: '끝까지 펼치기' }).click();
  await expect(page.getByRole('alert')).toContainText('연결이 끊겼습니다');
  await expect(page.locator('.turn')).toHaveCount(3);
  const said = await page.locator('.turn .move').allInnerTexts();
  await page.getByRole('button', { name: /이어서 하기 \(남은 대사 3개\)/ }).click();
  await watchAll(page);
  expect((await page.locator('.turn .move').allInnerTexts()).slice(0, 3)).toEqual(said);
  await expect(page.locator('.turn')).toHaveCount(6);
});

test('[T-E2E-12] 저장이 막힌 브라우저에서는 미리 알리고, 그래도 쓸 수 있다', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  await page.goto('/#new');
  await expect(page.getByText('창을 닫으면 AI와 기록이 사라집니다')).toBeVisible();
  await page.getByLabel('AI 이름').fill('라면박사');
  await page.getByRole('button', { name: '등록하고 훈련실로' }).click();
  await say(page, '계란 넣어 말아?');
});
