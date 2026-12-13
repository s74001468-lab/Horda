import type { LLMProvider } from '../types';

/**
 * DeepSeek через origapi.net: API совместимо с OpenAI. Проверено живым запросом 13 декабря 2026.
 * Ключи: ORIGAPI_API_KEYS через запятую или один ORIGAPI_API_KEY. Сертификат у адреса обычный.
 * Строгую схему (response_format json_schema) сервис не соблюдает и отвечает прозой, поэтому просим json_object,
 * а саму схему общий слой дописывает в системный промпт.
 * Пределы сервиса на один ключ, измерены нагрузкой: 8 одновременных запросов и 60 запросов в минуту, лишним 429.
 * Одновременность держит очередь слоя (LLM_CONCURRENCY_DEEPSEEK, по умолчанию 6).
 * Минуту считаем сами (ORIGAPI_RPM, по умолчанию 56): когда запас кончился, вызов не уходит в сеть,
 * слой сразу идёт к запасной модели и человек не ждёт заведомый отказ.
 */
const CHAT_URL = 'https://origapi.net/v1/chat/completions';
const WINDOW_MS = 60_000;
/** После отказа сервиса по минутному лимиту ключ отдыхает: повторные вызовы только тратят время */
const COOLDOWN_MS = 15_000;

interface KeyState {
  calls: number[];
  blockedUntil: number;
}

// Состояние живёт на globalThis: Next.js может загрузить модуль больше одного раза
const holder = globalThis as unknown as { __hordaDeepseek?: Map<string, KeyState> };
const usage = (holder.__hordaDeepseek ??= new Map<string, KeyState>());

const keys = (): string[] =>
  (process.env.ORIGAPI_API_KEYS ?? process.env.ORIGAPI_API_KEY ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean);
const perMinute = () => Number(process.env.ORIGAPI_RPM ?? 56);

function stateOf(key: string, now: number): KeyState {
  let state = usage.get(key);
  if (!state) usage.set(key, (state = { calls: [], blockedUntil: 0 }));
  while (state.calls.length && now - state.calls[0] >= WINDOW_MS) state.calls.shift();
  return state;
}

/** Ключ с наибольшим запасом в текущей минуте или null, если запаса нет ни у одного */
function freeKey(now = Date.now()): string | null {
  let best: string | null = null;
  let bestLeft = 0;
  for (const key of keys()) {
    const state = stateOf(key, now);
    const left = state.blockedUntil > now ? 0 : perMinute() - state.calls.length;
    if (left > bestLeft) {
      best = key;
      bestLeft = left;
    }
  }
  return best;
}

/** Сброс счётчиков минуты, нужен тестам */
export const resetDeepseekUsage = () => usage.clear();

export const deepseek: LLMProvider = {
  name: 'deepseek',

  isConfigured: () => keys().length > 0,

  ready: () => freeKey() != null,

  async complete({ system, user, maxTokens, signal }) {
    const key = freeKey();
    if (!key) throw new Error('DeepSeek: лимит запросов в минуту исчерпан');
    const state = stateOf(key, Date.now());
    state.calls.push(Date.now());
    const response = await fetch(process.env.ORIGAPI_CHAT_URL ?? CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL ?? 'deepseek-v4-pro',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: maxTokens,
        // Низкая температура: разбор задачи должен быть повторяемым, а текст брифа спокойным
        temperature: Number(process.env.DEEPSEEK_TEMPERATURE ?? 0.2),
        response_format: { type: 'json_object' },
        stream: false,
      }),
      signal,
    });
    // 429 и 5xx общий слой сразу передаёт следующему провайдеру в цепочке
    if (!response.ok) {
      const body = (await response.text()).slice(0, 300);
      if (response.status === 429 && /per minute/i.test(body)) state.blockedUntil = Date.now() + COOLDOWN_MS;
      throw new Error(`DeepSeek ${response.status}: ${body}`);
    }
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new Error('DeepSeek: в ответе нет choices[0].message.content');
    return text;
  },
};
