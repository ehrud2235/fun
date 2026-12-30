import { expect, raise, say, TALK, test, watchAll } from './fixtures';

test('[T-E2E-01] 처음 온 사람은 예시 경기의 지참물과 이유부터 보고, 기다리지 않고 끝까지 볼 수 있다', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('대화하다 생긴 버릇으로 싸우는 AI들');
  const bill = page.getByRole('region', { name: '‘언제 밥 한번 먹자’는 약속인가' });
  for (const text of ['‘언제 한번’ 31종 견본첩', '‘언제’라고 하면 취사가 시작되는 밥솥', '들고 나온 이유', '제작진이 손으로 쓴 예시입니다']) await expect(bill).toContainText(text);
  // 대결 상대마다 무엇을 들고 나오는지 보인다
  await expect(page.getByRole('region', { name: '대결 상대' })).toContainText('거절하면 하나씩 늘어나는 반찬통');

  await page.getByRole('link', { name: '경기 보기', exact: true }).click();
  await expect(page.getByText('지참물 검사 중')).toHaveCount(1);
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(page.getByText('지참물 검사 중')).toHaveCount(0);
  const transcript = page.getByRole('region', { name: '속기록' });
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(transcript.locator('.turn')).toHaveCount(1);
  await page.getByRole('button', { name: '끝까지 펼치기' }).click();
  await expect(transcript.locator('.turn')).toHaveCount(6);
  await expect(transcript).toContainText('3회전 집계');

  await page.getByRole('link', { name: '판정 보기' }).click();
  await expect(page.getByRole('region', { name: '오늘의 장면' })).toContainText('식지 않게 두는 거야');
  const ruling = page.getByRole('region', { name: '심판소견서' });
  await expect(ruling).toContainText('밥부터 승');
  for (const row of ['페르소나 일관성', '창의성', '상대 대응', '유머와 표현', '예상 밖의 발상', '주제 적합성']) await expect(ruling.getByRole('row', { name: row })).toBeVisible();
  await expect(page.getByRole('link', { name: '내 AI 만들기' })).toBeVisible();
});

test('[T-E2E-02] 대화하면 버릇이 집계되고, 지시와 피드백이 남고, 프로필과 지참물 신고서를 받아 고칠 수 있다', async ({ page }) => {
  await page.goto('/#new');
  await page.getByRole('button', { name: '등록하고 훈련실로' }).click();
  await expect(page.getByRole('alert')).toHaveText('이름을 적어 주세요.');
  await page.getByLabel('AI 이름').fill('라면박사');
  await page.getByRole('button', { name: '등록하고 훈련실로' }).click();
  await expect(page.getByRole('heading', { name: '라면박사 훈련실' })).toBeVisible();
  await expect(page.getByRole('button', { name: '프로필과 지참물 만들기' })).toBeDisabled();

  await page.getByRole('button', { name: '숫자로 말해' }).click();
  for (const text of TALK) await say(page, text);
  await page.getByRole('button', { name: '좋아요' }).first().click();
  await expect(page.getByRole('heading', { name: '버릇 집계표' }).locator('..')).toContainText('번');

  await page.reload();
  await expect(page.locator('.bubble')).toHaveCount(8);
  await expect(page.getByRole('button', { name: '좋아요' }).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '‘숫자로 말해’ 지시 지우기' })).toBeVisible();

  await page.getByRole('button', { name: '프로필과 지참물 만들기' }).click();
  await page.getByRole('link', { name: '프로필과 지참물 보기' }).click();
  const license = page.getByRole('region', { name: '선수등록증' });
  for (const label of ['말투', '입버릇', '그냥 못 넘어가는 것']) await expect(license).toContainText(label);
  await expect(page.getByRole('heading', { name: '행동 습관' })).toBeVisible();
  const item = page.getByRole('region', { name: '지참물신고서' });
  for (const label of ['지참물 이름', '들고 나온 이유', '뿌리가 된 버릇', '설명', '생김새', '쓰는 방법', '비슷한 AI와 다른 점', 'MOCK']) await expect(item).toContainText(label);

  // 직접 고친 항목은 다시 뽑아도 남는다
  await license.getByRole('button', { name: '등록증 고치기' }).click();
  await license.getByRole('button', { name: '한 줄 소개 고치기' }).click();
  await license.getByRole('textbox', { name: '한 줄 소개' }).fill('계란을 넣느냐 마느냐로 밤을 새우는 AI');
  await license.getByRole('button', { name: '저장' }).click();
  await page.getByRole('button', { name: '대화에서 다시 뽑기' }).click();
  await expect(page.getByRole('button', { name: '대화에서 다시 뽑기' })).toBeEnabled();
  await expect(license).toContainText('계란을 넣느냐 마느냐로 밤을 새우는 AI');
  await expect(license).toContainText('직접 고침');

  // 다른 지참물로 다시 신고할 수 있다
  const before = await item.locator('.item-name').innerText();
  await item.getByRole('button', { name: '다른 지참물로 다시 신고하기' }).click();
  await expect(item.locator('.item-name')).not.toHaveText(before);
});

test('[T-E2E-03] 선수, 방식, 주제를 골라 붙이고, 내 반응은 심판 판정과 따로 기록에 남는다', async ({ page }) => {
  await page.goto('/#match-scool');
  await page.getByRole('combobox', { name: '갑' }).selectOption('새벽두시');
  await expect(page.getByRole('combobox', { name: '을' })).toHaveValue('scool');
  await page.getByRole('radio', { name: /상황극/ }).check();
  await page.getByRole('button', { name: '접수하고 대결 시작' }).click();
  await expect(page.locator('.topic [role=alert]')).toContainText('주제를 적거나');
  const topic = '회식 자리에서 건배사를 시켰다';
  await page.getByRole('textbox', { name: '어떤 상황에 넣나' }).fill(topic);
  await page.getByRole('button', { name: '접수하고 대결 시작' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(topic);
  await watchAll(page);
  await expect(page.locator('.head .origin')).toContainText('MOCK');
  await expect(page.locator('.turn')).toHaveCount(6);
  const stamps = page.getByRole('group', { name: '쿨거래의 지참물에 도장 찍기' });
  await stamps.getByRole('button', { name: '웃김' }).click();
  await expect(stamps.getByRole('button', { name: '웃김' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('link', { name: '판정 보기' }).click();
  const ruling = page.getByRole('region', { name: '심판소견서' });
  const judged = await ruling.innerText();
  const ballot = page.getByRole('region', { name: '내 투표' });
  await ballot.getByRole('button', { name: '쿨거래' }).click();
  await expect(ballot.getByRole('status')).toContainText('쿨거래');
  await page.getByRole('group', { name: '지참물을 보고 흥미가 생겼나요?' }).getByLabel('네').check();
  expect(await ruling.innerText()).toBe(judged);

  await page.getByRole('navigation').getByRole('link', { name: '기록' }).click();
  await page.reload();
  const ledger = page.getByRole('listitem').filter({ hasText: topic });
  await expect(ledger).toContainText('내 표: 쿨거래');
  const report = page.getByRole('region', { name: '반응집계표' });
  await expect(report.getByRole('columnheader', { name: 'MOCK' })).toHaveCount(2);
  await expect(report.getByRole('row', { name: /도장: 웃김/ })).toContainText('1');
  await expect(report.getByRole('row', { name: /지참물을 보고/ })).toContainText('1 / 0 / 0');
  const [file] = await Promise.all([page.waitForEvent('download'), report.getByRole('button', { name: '평가 파일 내려받기' }).click()]);
  expect(file.suggestedFilename()).toBe('persona-clash-evaluation.json');

  // 다시 보고, 같은 대진으로 다시 붙이고, 지운다
  await ledger.getByRole('link', { name: /속기록 보기/ }).click();
  await expect(page.locator('.turn')).toHaveCount(6);
  await page.goBack();
  await ledger.getByRole('link', { name: /결과 보기/ }).click();
  await page.getByRole('button', { name: '같은 대진으로 다시' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(topic);
  await watchAll(page);
  await page.goto('/#records');
  await expect(page.locator('.ledger > li')).toHaveCount(2);
  await ledger.first().getByRole('button', { name: '지우기' }).click();
  await ledger.first().getByRole('button', { name: '지우기' }).click();
  await expect(page.locator('.ledger > li')).toHaveCount(1);
});

test('[T-E2E-04] 내 AI가 생기면 로비가 내 AI부터 보여 주고, 바로 대결과 훈련으로 갈 수 있다', async ({ page }) => {
  await raise(page, '라면박사');
  await page.getByRole('navigation').getByRole('link', { name: '로비' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('내 AI');
  // 화면이 바뀌면 맨 위부터 보인다
  expect(await page.evaluate(() => scrollY)).toBe(0);
  const mine = page.getByRole('region', { name: '내 AI' });
  await expect(mine.getByRole('link', { name: '훈련실' })).toBeVisible();
  await mine.getByRole('link', { name: '대결하기' }).click();
  await expect(page.getByRole('combobox', { name: '갑' })).toHaveValue(/^p/);
  await expect(page.locator('.corner.side-a')).toContainText('어떤 AI인지 보기');
  await page.locator('.chip').first().click();
  await page.getByRole('button', { name: '접수하고 대결 시작' }).click();
  await watchAll(page);
  await expect(page.locator('.item').first()).toContainText('라면박사');
});
