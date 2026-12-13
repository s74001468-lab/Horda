import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deepseek, resetDeepseekUsage } from '../providers/deepseek';

/** Поддельный сервис: ответ модели приходит через заданное время или не приходит до отмены */
function fakeService(delays: Record<string, number | 'never' | 429>) {
  const seen: string[] = [];
  vi.stubGlobal('fetch', (_url: string, init: { body: string; signal?: AbortSignal }) => {
    const model = JSON.parse(init.body).model as string;
    seen.push(model);
    const delay = delays[model];
    return new Promise((resolve, reject) => {
      const fail = () => reject(new Error('The operation was aborted'));
      if (init.signal?.aborted) return fail();
      init.signal?.addEventListener('abort', fail, { once: true });
      if (delay === 'never') return;
      if (delay === 429) return resolve({ ok: false, status: 429, text: async () => 'Too many concurrent requests' });
      setTimeout(
        () => resolve({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: `{"from":"${model}"}` } }] }) }),
        delay,
      );
    });
  });
  return seen;
}
const ask = (signal?: AbortSignal) => deepseek.complete({ system: 's', user: 'u', jsonSchema: {}, maxTokens: 10, signal });

describe('DeepSeek: старшая модель и страховка быстрой', () => {
  beforeEach(() => {
    process.env.ORIGAPI_API_KEY = 'test-key';
    process.env.DEEPSEEK_MODELS = 'pro,flash';
    process.env.DEEPSEEK_HEDGE_MS = '40';
    resetDeepseekUsage();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.ORIGAPI_API_KEY;
    delete process.env.DEEPSEEK_MODELS;
    delete process.env.DEEPSEEK_HEDGE_MS;
    delete process.env.ORIGAPI_RPM;
  });

  it('старшая ответила вовремя: быстрая не зовётся', async () => {
    const seen = fakeService({ pro: 5, flash: 5 });
    expect(await ask()).toContain('pro');
    expect(seen).toEqual(['pro']);
  });

  it('старшая молчит: отвечает быстрая, следующий вызов идёт сразу к ней', async () => {
    const seen = fakeService({ pro: 'never', flash: 5 });
    expect(await ask()).toContain('flash');
    expect(seen).toEqual(['pro', 'flash']);
    expect(await ask()).toContain('flash');
    expect(seen).toEqual(['pro', 'flash', 'flash']);
  });

  it('старшая ответила после порога, но раньше быстрой: это длинный ответ, а не медленная работа', async () => {
    const seen = fakeService({ pro: 90, flash: 'never' });
    expect(await ask()).toContain('pro');
    expect(seen).toEqual(['pro', 'flash']);
    // Память о медленной работе не включилась: следующий вызов снова начинает со старшей
    expect(await ask()).toContain('pro');
    expect(seen.slice(2)).toEqual(['pro', 'flash']);
  });

  it('порог страховки растёт с длиной ответа', async () => {
    const seen = fakeService({ pro: 90, flash: 5 });
    // 40 мс и по 2 мс на знак ответа: при maxTokens 100 порог 240 мс, старшая успевает без страховки
    expect(await deepseek.complete({ system: 's', user: 'u', jsonSchema: {}, maxTokens: 100 })).toContain('pro');
    expect(seen).toEqual(['pro']);
  });

  it('старшая отказала сразу: ошибка уходит наверх без ожидания, быстрая не зовётся', async () => {
    const seen = fakeService({ pro: 429, flash: 5 });
    const started = Date.now();
    await expect(ask()).rejects.toThrow('DeepSeek 429');
    expect(Date.now() - started).toBeLessThan(35);
    expect(seen).toEqual(['pro']);
  });

  it('обе молчат: общий таймаут отменяет обе, ошибка одна', async () => {
    const seen = fakeService({ pro: 'never', flash: 'never' });
    await expect(ask(AbortSignal.timeout(120))).rejects.toThrow();
    expect(seen).toEqual(['pro', 'flash']);
  });

  it('свой счёт минуты: сверх предела вызов не уходит в сеть', async () => {
    process.env.ORIGAPI_RPM = '2';
    const seen = fakeService({ pro: 1, flash: 1 });
    await ask();
    await ask();
    expect(deepseek.ready?.()).toBe(false);
    await expect(ask()).rejects.toThrow('лимит запросов в минуту');
    expect(seen).toHaveLength(2);
  });
});
