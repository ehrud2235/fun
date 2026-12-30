import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaudePageProvider, PageEngine, type Sample } from '../../src/client/PageEngine';
import { CoreEngine } from '../../src/core/engine';
import { SAMPLES } from '../../src/core/samples';
import { LIMITS, type ChatLine } from '../../src/core/types';

type Input = Parameters<Sample>[0];
/** claude.ai 가 열어 주는 함수를 흉내 낸다. 실제 Claude 가 아니다. */
function pretend(answer: (input: Input) => string | object) {
  const calls: { input: Input; options: Parameters<Sample>[1] }[] = [];
  const sample: Sample = async (input, options) => {
    calls.push({ input, options });
    const result = answer(input);
    if (typeof result === 'object') throw result;
    return { text: result, truncated: false, modelTierApplied: 'default' };
  };
  return { sample, calls };
}
const openPage = (use: (name: string) => Promise<unknown>) => vi.stubGlobal('window', { claude: { use } });
afterEach(() => vi.unstubAllGlobals());

const hello = { name: '라면박사', intro: '', lines: [{ role: 'user' as const, text: '계란 넣어 말아?' }], directives: ['숫자로 말해'] };
const bytes = (input: Input) => new TextEncoder().encode(input.map((m) => m.content).join('')).length;

describe('체험 페이지의 Claude 호출', () => {
  it('[T-LLM-14] 지침과 형식을 첫 사용자 차례에 적고, 사용자 차례로 끝내고, 지난 답을 다시 쓰지 않는다', async () => {
    const { sample, calls } = pretend(() => '물론입니다. {"text":"계란은 두 개입니다."}');
    const reply = await new CoreEngine(new ClaudePageProvider(sample)).reply({
      ...hello,
      lines: [
        { role: 'user', text: '배고파' },
        { role: 'ai', text: '3분입니다.' },
        { role: 'user', text: '계란 넣어 말아?' },
      ],
    });
    expect(reply).toMatchObject({ text: '계란은 두 개입니다.', provenance: { mode: 'live', provider: 'claude-page', attempts: 1 } });
    const { input, options } = calls[0]!;
    expect(input.map((m) => m.role)).toEqual(['user', 'user', 'assistant', 'user']);
    expect(input[0]!.content).toContain('숫자로 말해');
    expect(input[0]!.content).toContain('"required":["text"]');
    expect(input.at(-1)!.content).toBe('계란 넣어 말아?');
    expect(options.cache).toBe(false);
    expect(options).not.toHaveProperty('model');
  });

  it('[T-LLM-15] 막힌 이유를 구분해 알리고, 실패해도 Mock 으로 바꾸거나 되풀이해 부르지 않는다', async () => {
    const cases: [object, string, string][] = [
      [{ code: 'not_granted' }, 'not_granted', '허락해야'],
      [{ code: 'sampling_disabled' }, 'not_granted', '이 계정에서는'],
      [{ code: 'capability_removed' }, 'not_granted', '이 화면에서는'],
      [{ code: 'rate_limited' }, 'rate_limited', '잠시 뒤에'],
      [{ code: 'rate_limited', reason: 'usage_limit' }, 'rate_limited', '사용 한도에 닿았습니다'],
      [{ code: 'refused' }, 'refused', '답하지 않겠다고'],
      [{ code: 'session_expired' }, 'auth', '다시 로그인'],
      [{ code: 'cancelled' }, 'cancelled', '멈췄습니다'],
      [{ code: 'upstream_error' }, 'unavailable', '연결하지 못했습니다'],
      [{ code: '처음 보는 오류' }, 'unavailable', '연결하지 못했습니다'],
    ];
    for (const [error, code, text] of cases) {
      const { sample, calls } = pretend(() => error);
      openPage(async (name) => (name === 'sample' ? sample : null));
      const engine = new PageEngine();
      await expect(engine.reply(hello)).rejects.toMatchObject({ code, message: expect.stringContaining(text) });
      expect(calls).toHaveLength(1);
      expect((await engine.status()).mode).toBe('live');
    }
    // 빈 답은 형식을 못 맞춘 답으로 보고 한 번만 다시 묻는다
    const empty = pretend(() => ({ code: 'empty_completion' }));
    await expect(new CoreEngine(new ClaudePageProvider(empty.sample)).reply(hello)).rejects.toMatchObject({ code: 'invalid_output' });
    expect(empty.calls).toHaveLength(2);
  });

  it('[T-LLM-16] Claude 를 부를 수 없는 곳이면 처음부터 Mock 이라고 알리고, 확인을 기다리는 동안에도 멈출 수 있다', async () => {
    openPage(async () => null);
    const engine = new PageEngine();
    expect((await engine.status()).mode).toBe('mock');
    expect((await engine.reply(hello)).provenance.mode).toBe('mock');
    vi.unstubAllGlobals();
    expect((await new PageEngine().status()).mode).toBe('mock');

    openPage(() => new Promise(() => {}));
    const controller = new AbortController();
    const waiting = new PageEngine().reply(hello, controller.signal);
    controller.abort();
    await expect(waiting).rejects.toMatchObject({ code: 'cancelled' });
  });

  it('[T-LLM-17] 아주 긴 대화도 페이지의 길이 한도(256KB) 안에서 묻는다', async () => {
    const { sample, calls } = pretend(() => ({ code: 'refused' }));
    const engine = new CoreEngine(new ClaudePageProvider(sample));
    const lines: ChatLine[] = Array.from({ length: 200 }, (_, i) => ({ role: i % 2 ? 'user' : 'ai', text: '가'.repeat(LIMITS.message * 2), reaction: 'like' }));
    const directives = Array.from({ length: 30 }, () => '가'.repeat(LIMITS.directive));
    const profile = SAMPLES[0]!.profile;
    await expect(engine.reply({ ...hello, lines, directives, profile })).rejects.toMatchObject({ code: 'refused' });
    await expect(engine.profile({ ...hello, lines, directives, previous: profile })).rejects.toMatchObject({ code: 'refused' });
    expect(calls).toHaveLength(2);
    for (const { input } of calls) expect(bytes(input)).toBeLessThan(256 * 1024);
  });
});
