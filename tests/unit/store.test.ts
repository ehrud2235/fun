import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveService } from '../../src/client/SaveService';
import { AppStore, fightersOf } from '../../src/client/store';
import { CoreEngine } from '../../src/core/engine';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ModelError, type ModelProvider, type ProviderRequest } from '../../src/core/ModelGateway';
import { SAMPLES } from '../../src/core/samples';

const [a, b] = SAMPLES as [(typeof SAMPLES)[number], (typeof SAMPLES)[number]];

/** Mock 이 답하되, 정해 둔 일 앞에서 실패하거나 멈춰 있는 LLM */
class Flaky implements ModelProvider {
  readonly id = 'flaky';
  readonly mode = 'mock';
  readonly model = 'flaky';
  private readonly inner = new MockProvider();
  constructor(private readonly before: (request: ProviderRequest) => void | Promise<void>) {}
  async complete(request: ProviderRequest) {
    await this.before(request);
    return this.inner.complete(request);
  }
}

async function open(provider: ModelProvider, name = `store-${Math.random()}`) {
  const save = await SaveService.open(name);
  const store = new AppStore();
  await store.start(new CoreEngine(provider), save);
  /** 작업이 끝날 때까지 기다린다 */
  const settled = (id: string) =>
    new Promise<void>((resolve) => {
      const check = () => {
        if (store.get().jobs[`battle:${id}`]?.running) return;
        stop();
        resolve();
      };
      const stop = store.subscribe(check);
      check();
    });
  return { store, save, settled };
}

describe('대결 보관', () => {
  let turns = 0;
  beforeEach(() => void (turns = 0));

  it('[T-BTL-13] 벌어지는 대로 저장하고, 끊긴 대결을 이으면 지참물과 앞선 대사가 그대로다', async () => {
    const { store, save, settled } = await open(
      new Flaky((r) => {
        if (r.task === 'battle.turn' && ++turns === 4) throw new ModelError('unavailable', '연결이 끊겼습니다.');
      }),
    );
    const id = store.startBattle({ mode: 'verbal', topic: '회의는 메일로 대신할 수 있는가', a, b });
    await settled(id);
    const cut = store.battle(id)!;
    expect(cut).toMatchObject({ status: 'stopped', problem: { message: '연결이 끊겼습니다.' } });
    expect(cut.turns).toHaveLength(3);
    expect(await save.all('battles')).toEqual([cut]);

    await store.runBattle(id);
    const done = store.battle(id)!;
    expect(done.status).toBe('done');
    expect(done.problem).toBeUndefined();
    expect(done.items).toEqual(cut.items);
    expect(done.turns.slice(0, 3)).toEqual(cut.turns);
    expect(done.turns).toHaveLength(6);
    expect(await save.all('battles')).toEqual([done]);
  });

  it('[T-BTL-14] 사용자가 멈춘 것은 문제로 적지 않고, 지운 대결은 되살아나지 않는다', async () => {
    const { store, save, settled } = await open(
      new Flaky((r) => {
        if (r.task !== 'battle.turn' || ++turns !== 2) return;
        return new Promise<void>((_, reject) => r.signal?.addEventListener('abort', () => reject(new ModelError('cancelled', '멈춤'))));
      }),
    );
    const waitForTurn = (id: string) =>
      new Promise<void>((resolve) => {
        const stop = store.subscribe(() => {
          if (store.battle(id)?.turns.length === 1) {
            stop();
            resolve();
          }
        });
      });
    const id = store.startBattle({ mode: 'wild', topic: '비가 오는데 우산이 하나뿐이다', a, b });
    await waitForTurn(id);
    store.stopBattle(id);
    await settled(id);
    expect(store.battle(id)).toMatchObject({ status: 'stopped' });
    expect(store.battle(id)!.problem).toBeUndefined();
    expect(store.get().jobs[`battle:${id}`]).toBeUndefined();

    const run = store.runBattle(id);
    store.removeBattle(id);
    await run;
    expect(store.battle(id)).toBeUndefined();
    expect(await save.all('battles')).toEqual([]);
  });

  it('[T-BTL-15] 다음 대결에는 지난번에 들고 나온 지참물을 피하라고 넘긴다', async () => {
    const { store, settled } = await open(new MockProvider());
    const first = store.startBattle({ mode: 'verbal', topic: '회의는 메일로 대신할 수 있는가', a, b });
    await settled(first);
    const second = store.startBattle({ mode: 'verbal', topic: '회의는 메일로 대신할 수 있는가', a: b, b: a });
    await settled(second);
    const [before, after] = [store.battle(first)!, store.battle(second)!];
    expect(after.avoid).toEqual({ a: [before.items.b!.name], b: [before.items.a!.name] });
    expect(after.items.a!.name).not.toBe(before.items.b!.name);
    expect(after.items.b!.name).not.toBe(before.items.a!.name);
  });

  it('[T-BTL-16] 창이 닫혀 끊긴 대결은 다시 열었을 때 이어서 할 수 있다', async () => {
    const name = `store-${Math.random()}`;
    const { store, save } = await open(new Flaky((r) => (r.task === 'battle.turn' && ++turns === 3 ? new Promise<void>(() => {}) : undefined)), name);
    const id = store.startBattle({ mode: 'verbal', topic: '양말은 신던 짝끼리만 신어야 하는가', a, b });
    await new Promise<void>((resolve) => store.subscribe(() => store.battle(id)?.turns.length === 2 && resolve()));
    await save.all('battles');
    const reopened = await open(new MockProvider(), name);
    expect(reopened.store.battle(id)).toMatchObject({ status: 'stopped' });
    await reopened.store.runBattle(id);
    expect(reopened.store.battle(id)).toMatchObject({ status: 'done' });
    expect(reopened.store.battle(id)!.turns).toHaveLength(6);
  });

  it('[T-BTL-17] 지참물이 있는 AI만 대결 상대로 내놓고, 내 AI 가 먼저 나온다', async () => {
    const { store } = await open(new MockProvider());
    store.create({ name: '아직', intro: '' });
    const ready = store.create({ name: '준비됨', intro: '' });
    store.update(ready.id, () => ({ profile: a.profile, signature: a.signature }));
    const list = fightersOf(store.get().personas);
    expect(list.map((f) => f.card.name)).toEqual(['준비됨', ...SAMPLES.map((s) => s.name)]);
    expect(list[0]!.origin).toBe('mine');
  });
});

describe('받은 카드와 반응', () => {
  it('[T-SAV-03] 쓰는 도중에 저장이 막히면(용량 초과 등) 그때 알린다', async () => {
    const { store, save } = await open(new MockProvider());
    expect(store.get().persistent).toBe(true);
    save.put = () => Promise.reject(new DOMException('가득 참', 'QuotaExceededError'));
    store.create({ name: '가', intro: '' });
    await vi.waitFor(() => expect(store.get().persistent).toBe(false));
    expect(store.get().personas).toHaveLength(1);
  });

  it('[T-SHR-06] 받은 카드는 상대 명단에 오르고, 같은 선수는 새 카드로 바뀌며, 내 AI를 덮어쓰지 않는다', async () => {
    const { store, save } = await open(new MockProvider());
    const mine = store.create({ name: '내 것', intro: '' });
    store.enlist({ ...a, id: mine.id, name: '가로채기' });
    store.enlist({ ...a, name: '예시 바꿔치기' });
    expect(store.persona(mine.id)!.name).toBe('내 것');
    expect(store.persona(a.id)!.name).toBe(a.name);

    store.enlist({ ...a, id: 'pfriend', name: '친구 AI' });
    store.enlist({ ...a, id: 'pfriend', name: '친구 AI 2호' });
    const guests = fightersOf(store.get().personas).filter((f) => f.origin === 'guest');
    expect(guests.map((f) => f.card.name)).toEqual(['친구 AI 2호']);
    expect((await save.all('personas')).map((p) => p.name).sort()).toEqual(['내 것', '친구 AI 2호']);
  });

  it('[T-RES-06] 예시 경기에 반응을 남기면 그때 내 기록이 되고, 새로 열어도 남아 있다', async () => {
    const name = 'reactions';
    const first = await open(new MockProvider(), name);
    expect(first.store.get().battles).toEqual([]);
    first.store.stamp('show-verbal', 'item-b', 'laugh');
    first.store.vote('show-verbal', 'b');
    first.store.survey('show-verbal', 'curious', 'yes');
    expect(first.store.get().battles).toHaveLength(1);
    expect(Date.now() - Date.parse(first.store.battle('show-verbal')!.startedAt)).toBeLessThan(5000);

    const { store } = await open(new MockProvider(), name);
    expect(store.battle('show-verbal')).toMatchObject({ reactions: { 'item-b': ['laugh'] }, vote: 'b', survey: { curious: 'yes' } });
    store.removeBattle('show-verbal');
    expect(store.battle('show-verbal')!.vote).toBeUndefined();
  });
});
