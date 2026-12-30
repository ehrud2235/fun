import { decodeCard } from '../../src/core/share';
import { expect, raise, TALK, test } from './fixtures';

test('[T-E2E-05] 사용자가 보고 고른 것만 카드에 담기고, 다른 브라우저에서 상대로 등록된다', async ({ page, browser, baseURL }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await raise(page, '라면박사');
  const owner = (await page.getByText('주인', { exact: true }).locator('..').locator('dd').innerText()).trim();
  await page.getByRole('button', { name: '선수 카드 보내기' }).click();
  const box = page.getByRole('region', { name: '선수 카드 보내기' });
  await expect(box).toContainText('훈련실에서 나눈 대화, 붙여 넣은 글, 지시는 들어가지 않습니다');
  await expect(box).toContainText(owner);
  await expect(box.getByText('지참물 이름', { exact: true })).toBeVisible();
  await expect(box.getByRole('checkbox', { name: /지참물 이름/ })).toHaveCount(0);
  await box.getByLabel('주인').uncheck();
  await box.getByRole('button', { name: '이 내용으로 카드 만들기' }).click();
  await box.getByRole('button', { name: '코드 복사' }).click();
  await expect(box.getByRole('button', { name: '복사했습니다' })).toBeVisible();
  await expect(box).toContainText('라면박사와 붙을 수 있습니다');
  const code = await page.evaluate(() => navigator.clipboard.readText());
  const card = await decodeCard(code);
  expect(card).toMatchObject({ name: '라면박사', profile: { relationship: '' } });
  const sent = JSON.stringify(card);
  for (const text of TALK) expect(sent).not.toContain(text);

  // 다시 넣으면 전에 만든 코드는 버린다
  await box.getByLabel('주인').check();
  await expect(box.getByLabel('카드 코드')).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link', { name: '로비' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('내 AI');

  const other = await browser.newContext({ baseURL: baseURL! });
  const friend = await other.newPage();
  await friend.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await friend.goto(`/#card-${code}`);
  await expect(friend.getByRole('heading', { level: 1 })).toHaveText('라면박사');
  await expect(friend.getByRole('region', { name: '지참물신고서' })).toContainText('들고 나온 이유');
  await friend.getByRole('button', { name: '선수로 등록하고 붙어 보기' }).click();
  await expect(friend.getByRole('combobox', { name: '을' })).toHaveValue(card.id);
  await friend.goto('/#card');
  await friend.getByLabel('카드 코드').fill(`${code.slice(0, 80)} 잘림`);
  await friend.getByRole('button', { name: '카드 확인' }).click();
  await expect(friend.getByRole('alert')).toContainText('중간에 잘렸거나');
  await other.close();
});

test('[T-E2E-06] 대화를 그대로 옮긴 글이 있으면 고치거나 뺄 때까지 카드를 만들지 않는다', async ({ page }) => {
  await raise(page, '라면박사');
  const license = page.getByRole('region', { name: '선수등록증' });
  await license.getByRole('button', { name: '등록증 고치기' }).click();
  await license.getByRole('button', { name: '그냥 못 넘어가는 것 고치기' }).click();
  await license.getByRole('textbox', { name: '그냥 못 넘어가는 것' }).fill(TALK[1]!);
  await license.getByRole('button', { name: '저장' }).click();

  await page.getByRole('button', { name: '선수 카드 보내기' }).click();
  const box = page.getByRole('region', { name: '선수 카드 보내기' });
  await expect(box.getByRole('alert')).toContainText('빨간 표시가 있는 칸 1개');
  await expect(box).toContainText('나눈 대화를 그대로 옮긴 부분이 있습니다');
  await expect(box.getByRole('button', { name: '이 내용으로 카드 만들기' })).toBeDisabled();
  await box.getByRole('button', { name: '그냥 못 넘어가는 것 고치기' }).click();
  await box.getByRole('textbox', { name: '그냥 못 넘어가는 것' }).fill('음식값보다 비싼 배달비');
  await box.getByRole('button', { name: '저장' }).click();
  await expect(box.getByRole('button', { name: '이 내용으로 카드 만들기' })).toBeEnabled();
});

test('[T-E2E-07] 마음에 든 장면을 그림과 글로 내보낸다', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#battle-show-wild');
  await page.getByRole('button', { name: '끝까지 펼치기' }).click();
  const stamps = page.locator('.turn').nth(1).getByRole('group');
  await expect(stamps.getByRole('button', { name: '장면 내보내기' })).toHaveCount(0);
  await stamps.getByRole('button', { name: '보여주고 싶음' }).click();
  await stamps.getByRole('button', { name: '장면 내보내기' }).click();

  const dialog = page.getByRole('dialog', { name: '장면 내보내기' });
  const picture = dialog.getByRole('img');
  await expect(picture).toBeVisible({ timeout: 8000 });
  expect(await picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight >= 1080])).toEqual([1080, true]);
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: '그림 저장' }).click()]);
  expect(file.suggestedFilename()).toBe('persona-clash.png');
  await dialog.getByRole('button', { name: '글 복사' }).click();
  await expect(dialog.getByRole('button', { name: '복사했습니다' })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  for (const part of ['엘리베이터가 11.5층에서 멈췄다', '빠른환승', '새벽두시', '제작진이 손으로 쓴 예시입니다']) expect(text).toContain(part);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
