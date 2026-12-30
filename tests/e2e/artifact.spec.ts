import type { Page } from '@playwright/test';
import { expect, raise, test, watchAll } from './fixtures';

/** claude.ai 에 올리는 체험 묶음. 서버 없이 페이지 안에서 대결 엔진이 돈다. */
test.use({ baseURL: 'http://127.0.0.1:8798' });

/** claude.ai 가 열어 주는 기능을 흉내 낸다. 답은 정해져 있고 실제 Claude 가 아니다. */
async function pretendClaude(page: Page) {
  await page.addInitScript(() => {
    const point = { first: 6, second: 7, reason: '이유를 적습니다.' };
    const said = ['의자가 왜 열두 개입니까', '세 개는 삐걱거려', '그쪽이 부장님 자리입니다', '부장님은 밥 드셨대?', '뚜껑에 회의록을 적었습니다', '뚜껑은 돌려줘야지'];
    const seen: { input: { role: string; content: string }[]; saved: string[]; deny: boolean } = { input: [], saved: [], deny: false };
    let turn = 0;
    let items = 0;
    const answer = (text: string) => {
      if (text.includes('대회의 심판이다'))
        return {
          scores: { persona: point, creativity: point, response: point, humor: point, surprise: point, topic: point },
          rounds: [1, 2, 3].map((round) => ({ round, edge: 'even', note: '비겼습니다.' })),
          comment: '총평입니다.',
          bestLine: { line: 1, why: '이유' },
          bestMove: { line: 2, why: '이유' },
        };
      if (text.includes('오늘 대결에 들고 나온 것을 적는다')) {
        const name = ['회의실 의자 번호표', '식은 도시락 뚜껑'][items++ % 2];
        return { name, kind: '물건', description: '설명입니다.', usage: '이렇게 씁니다.', link: '버릇에서 나왔습니다.', surprise: '달라졌습니다.', entrance: '들고 나옵니다.' };
      }
      turn++;
      return { hook: '의자', move: `${turn}번 수`, speech: `${said[turn - 1]}.`, action: `${turn}번 행동을 한다.` };
    };
    const sample = async (input: { role: string; content: string }[]) => {
      seen.input.push(...[input[0]!, input.at(-1)!]);
      if (seen.deny) throw { code: 'not_granted', message: 'declined' };
      return { text: JSON.stringify(answer(input.map((m) => m.content).join('\n'))), truncated: false, modelTierApplied: 'default' };
    };
    const downloads = { save: async ({ filename, data }: { filename: string; data: Blob }) => void seen.saved.push(`${filename} ${data.type}`) };
    Object.assign(window, { seen, claude: { use: async (name: string) => ({ sample, downloads })[name] ?? null } });
  });
}
const seen = <T,>(page: Page, read: (s: { input: { role: string; content: string }[]; saved: string[]; deny: boolean }) => T) => page.evaluate(`(${read.toString()})(window.seen)`) as Promise<T>;

test('[T-E2E-13] 체험 묶음은 서버를 부르지 않고 돌고, Claude 를 쓸 수 없으면 처음부터 MOCK 이라고 적는다', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:8798/') && !/^(data|blob):|fonts\./.test(r.url())) outside.push(r.url());
    if (r.url().includes('/api')) outside.push(r.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('대화하다 생긴 버릇으로 싸우는 AI들');
  await expect(page.locator('.top .origin')).toHaveText('MOCK');
  await raise(page, '라면박사');
  await expect(page.getByRole('region', { name: '지참물신고서' })).toContainText('MOCK');
  await page.getByRole('link', { name: '대결하기' }).click();
  await expect(page.locator('.notice').first()).toContainText('claude.ai에 로그인해서 열면 실제 Claude가 답합니다');
  await page.locator('.chip').first().click();
  await page.getByRole('button', { name: '접수하고 대결 시작' }).click();
  await watchAll(page);
  await page.getByRole('link', { name: '판정 보기' }).click();
  await expect(page.locator('.head .origin')).toContainText('MOCK');
  // 파일로 저장할 수 없는 곳에서는 저장 단추가 없고, 카드 링크도 만들지 않는다
  await page.getByRole('button', { name: /장면 내보내기/ }).first().click();
  const dialog = page.getByRole('dialog', { name: '장면 내보내기' });
  await expect(dialog.getByRole('img')).toBeVisible({ timeout: 8000 });
  await expect(dialog).toContainText('그림을 길게 누르거나');
  await expect(dialog.getByRole('button', { name: '그림 저장' })).toHaveCount(0);
  expect(outside).toEqual([]);
});

test('[T-E2E-14] claude.ai 안에서는 보는 사람의 Claude 로 대결하고, 허락하지 않으면 Mock 으로 바꾸지 않고 이유를 알린다', async ({ page }) => {
  await pretendClaude(page);
  await page.goto('/#match');
  await expect(page.locator('.top .origin')).toHaveText('LIVE');
  await expect(page.locator('.notice').first()).toContainText('사용량도 그 계정에서 나갑니다');
  await page.locator('.chip').first().click();
  await seen(page, (s) => (s.deny = true));
  await page.getByRole('button', { name: '접수하고 대결 시작' }).click();
  await expect(page.getByRole('alert')).toContainText('Claude를 쓰도록 허락해야');
  await expect(page.getByText('지참물 검사 전')).toHaveCount(2);
  await expect(page.getByText('MOCK')).toHaveCount(0);

  await seen(page, (s) => {
    s.deny = false;
    s.input.length = 0;
  });
  await page.getByRole('button', { name: '다시 시작하기' }).click();
  await watchAll(page);
  const sent = await seen(page, (s) => s.input);
  expect(sent).toHaveLength(2 * 9);
  expect(sent.every((m) => m.role === 'user')).toBe(true);
  expect(sent[0]!.content).toContain('JSON 스키마');
  await page.getByRole('link', { name: '판정 보기' }).click();
  await expect(page.locator('.head .origin')).toHaveText('LIVE');
  await expect(page.getByText('MOCK')).toHaveCount(0);

  await page.getByRole('button', { name: /장면 내보내기/ }).first().click();
  const dialog = page.getByRole('dialog', { name: '장면 내보내기' });
  await dialog.getByRole('button', { name: '그림 저장' }).click({ timeout: 8000 });
  await expect(dialog.getByRole('button', { name: '저장했습니다' })).toBeVisible();
  expect(await seen(page, (s) => s.saved)).toEqual(['persona-clash.png image/png']);
});
