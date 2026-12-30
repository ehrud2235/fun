import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ModelError, ModelGateway, parseJson, type ModelCall } from '../../src/core/ModelGateway';
import { ScriptedProvider } from '../helpers';

const Line = z.object({ text: z.string() });
const call = (extra: Partial<ModelCall<{ text: string }>> = {}): ModelCall<{ text: string }> => ({
  task: 'training.reply',
  system: '너는 시험용이다',
  messages: [{ role: 'user', content: '말해 봐' }],
  schema: Line,
  effort: 'low',
  context: {},
  ...extra,
});

describe('ModelGateway', () => {
  it('[T-LLM-01] 앞뒤에 군말이 붙어도 JSON 을 꺼내 검증한다', async () => {
    const gateway = new ModelGateway(new ScriptedProvider('네! 여기 있습니다.\n```json\n{"text":"안녕"}\n```'));
    const reply = await gateway.run(call());
    expect(reply.data).toEqual({ text: '안녕' });
    expect(reply.provenance).toMatchObject({ mode: 'live', provider: 'scripted', attempts: 1, inputTokens: 100, outputTokens: 20 });
    expect(parseJson('{"a":1')).toBeUndefined();
    // 글 안에서 줄을 그냥 바꾼 JSON
    expect(parseJson('{\n  "text": "첫 줄\n둘째 줄"\n}')).toEqual({ text: '첫 줄 둘째 줄' });
  });

  it('[T-LLM-02] 형식이 틀리면 이유를 붙여 한 번 더 묻고, 그래도 틀리면 오류를 낸다', async () => {
    const provider = new ScriptedProvider('{"txt":"틀림"}', '{"text":"고침"}');
    const reply = await new ModelGateway(provider).run(call());
    expect(reply.data.text).toBe('고침');
    expect(reply.provenance).toMatchObject({ attempts: 2, inputTokens: 200, outputTokens: 40 });
    expect(provider.requests[1]!.messages.at(-1)!.content).toContain('접수되지 않았다');
    expect(provider.requests[1]!.messages.at(-2)).toEqual({ role: 'assistant', content: '{"txt":"틀림"}' });

    const quoted = new ScriptedProvider('{"text":"그건 "적당히"가 아니야"}', '{"text":"그건 ‘적당히’가 아니야"}');
    expect((await new ModelGateway(quoted).run(call())).data.text).toBe('그건 ‘적당히’가 아니야');
    expect(quoted.requests[1]!.messages.at(-1)!.content).toContain('큰따옴표');

    const broken = new ScriptedProvider('모르겠어요');
    await expect(new ModelGateway(broken).run(call())).rejects.toMatchObject({ code: 'invalid_output' });
    expect(broken.requests).toHaveLength(2);
  });

  it('[T-LLM-03] 내용 검토에 걸리면 다시 묻고, 끝내 안 고쳐지면 문제를 알려 준다', async () => {
    const review = (d: { text: string }) => (d.text.includes('검') ? '검은 쓸 수 없다' : null);
    const fixed = await new ModelGateway(new ScriptedProvider({ text: '녹슨 검' }, { text: '반찬통' })).run(call({ review }));
    expect(fixed).toMatchObject({ data: { text: '반찬통' }, unresolved: null });

    const stubborn = await new ModelGateway(new ScriptedProvider({ text: '녹슨 검' })).run(call({ review }));
    expect(stubborn.unresolved).toBe('검은 쓸 수 없다');
  });

  it('[T-LLM-04] 실제 LLM 이 실패하면 Mock 으로 바꾸지 않고 오류를 그대로 알린다', async () => {
    const down = new ScriptedProvider(new ModelError('rate_limited', '한도'));
    await expect(new ModelGateway(down).run(call())).rejects.toMatchObject({ code: 'rate_limited' });
    expect(down.requests).toHaveLength(1);
  });

  it('[T-LLM-05] 단가를 주면 비용을 계산하고, 안 주면 비워 둔다', async () => {
    const paid = await new ModelGateway(new ScriptedProvider({ text: '네' }), { input: 10, output: 50 }).run(call());
    expect(paid.provenance.costUsd).toBeCloseTo((100 * 10 + 20 * 50) / 1e6);
    const free = await new ModelGateway(new ScriptedProvider({ text: '네' })).run(call());
    expect(free.provenance.costUsd).toBeUndefined();
  });

  it('[T-LLM-06] Mock 은 결과에 mock 표식을 남기고, 같은 재료에는 같은 답을 준다', async () => {
    const provider = new MockProvider({ 'training.reply': (_c, random) => ({ text: String(random.int(0, 1e9)) }) });
    const gateway = new ModelGateway(provider);
    const first = await gateway.run(call({ context: { a: 1 } }));
    const again = await gateway.run(call({ context: { a: 1 } }));
    const other = await gateway.run(call({ context: { a: 2 } }));
    expect(first.provenance.mode).toBe('mock');
    expect(again.data).toEqual(first.data);
    expect(other.data).not.toEqual(first.data);
  });

  it('[T-LLM-07] 멈추라는 신호가 오면 더 부르지 않는다', async () => {
    const provider = new ScriptedProvider({ text: '네' });
    await expect(new ModelGateway(provider).run(call({ signal: AbortSignal.abort() }))).rejects.toMatchObject({ code: 'cancelled' });
    expect(provider.requests).toHaveLength(0);
  });
});
