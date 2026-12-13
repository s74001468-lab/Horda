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
 * Моделей две (DEEPSEEK_MODELS, по умолчанию deepseek-v4-pro и deepseek-v4.1-flash). Старшая точнее, но временами
 * отвечает по 8 секунд и дольше (замечено 13 декабря в 04:00). Если она молчит дольше порога (hedgeMs), тот же запрос
 * уходит быстрой модели и берётся первый ответ. Быстрая успела раньше или не ответил никто: следующие полторы минуты
 * вызовы идут сразу к быстрой. Старшая успела раньше: она просто писала длинный ответ, память о медленной работе не включается.
 * Потом старшую проверяет фоновая проба: человек её не ждёт.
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

const models = (): string[] =>
  (process.env.DEEPSEEK_MODELS ?? `${process.env.DEEPSEEK_MODEL ?? 'deepseek-v4-pro'},deepseek-v4.1-flash`)
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
/**
 * Сколько ждать старшую модель до страховки. Длинный ответ пишется дольше короткого, поэтому порог растёт с maxTokens:
 * разбор (500) ждёт 4,5 с, пояснения к командам (700) 4,9 с, вопросы (1000) 5,5 с, бриф (1100) 5,7 с.
 */
const hedgeMs = (maxTokens = 0) =>
  Number(process.env.DEEPSEEK_HEDGE_MS ?? 3500) + maxTokens * Number(process.env.DEEPSEEK_HEDGE_PER_TOKEN_MS ?? 2);
/** Сколько вызовы идут сразу к быстрой модели после медленного ответа старшей */
const SLOW_HOLD_MS = 90_000;

interface Speed {
  slow: boolean;
  slowUntil: number;
  probing: boolean;
}
const speedHolder = globalThis as unknown as { __hordaDeepseekSpeed?: Speed };
const speed = (speedHolder.__hordaDeepseekSpeed ??= { slow: false, slowUntil: 0, probing: false });

/** Сброс счётчиков и памяти о скорости, нужен тестам */
export const resetDeepseekUsage = () => {
  usage.clear();
  speed.slow = false;
  speed.slowUntil = 0;
  speed.probing = false;
};

interface Call {
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  signal?: AbortSignal;
}

/** Один запрос к сервису. Берёт ключ с запасом и записывает вызов в счёт минуты */
async function call({ model, system, user, maxTokens, signal }: Call): Promise<string> {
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
      model,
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
}

const both = (outer: AbortSignal | undefined, own: AbortSignal) => (outer ? AbortSignal.any([outer, own]) : own);

/** Фоновая проба старшей модели коротким запросом: ответила быстро, значит можно вернуться к ней */
function probeMain(main: string) {
  speed.probing = true;
  const started = Date.now();
  call({ model: main, system: 'Ответь JSON {"ok":true}', user: 'проверка', maxTokens: 10, signal: AbortSignal.timeout(hedgeMs()) })
    .then(
      () => {
        if (Date.now() - started < hedgeMs()) speed.slow = false;
        else speed.slowUntil = Date.now() + SLOW_HOLD_MS;
      },
      () => {
        speed.slowUntil = Date.now() + SLOW_HOLD_MS;
      },
    )
    .finally(() => {
      speed.probing = false;
    });
}

export const deepseek: LLMProvider = {
  name: 'deepseek',

  isConfigured: () => keys().length > 0,

  ready: () => freeKey() != null,

  async complete({ system, user, maxTokens, signal }) {
    const [main, spare] = models();
    const request = { system, user, maxTokens };
    if (!spare) return call({ ...request, model: main, signal });

    if (speed.slow) {
      if (Date.now() >= speed.slowUntil && !speed.probing) probeMain(main);
      return call({ ...request, model: spare, signal });
    }

    // Старшая модель и страховка: если она молчит дольше hedgeMs, тот же запрос уходит быстрой, берём первый ответ
    const mainCtl = new AbortController();
    const spareCtl = new AbortController();
    return new Promise<string>((resolve, reject) => {
      let done = false;
      let hedged = false;
      let spareFailed = false;
      let mainError: Error | null = null;
      const finish = (act: () => void) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        act();
        mainCtl.abort();
        spareCtl.abort();
      };
      // Старшая проиграла быстрой или не ответил никто: следующие вызовы пойдут сразу к быстрой
      const markSlow = () => {
        speed.slow = true;
        speed.slowUntil = Date.now() + SLOW_HOLD_MS;
      };
      const timer = setTimeout(() => {
        if (done || !freeKey()) return;
        hedged = true;
        call({ ...request, model: spare, signal: both(signal, spareCtl.signal) }).then(
          (text) =>
            finish(() => {
              markSlow();
              resolve(text);
            }),
          () => {
            spareFailed = true;
            if (mainError)
              finish(() => {
                markSlow();
                reject(mainError);
              });
          },
        );
      }, hedgeMs(maxTokens));
      call({ ...request, model: main, signal: both(signal, mainCtl.signal) }).then(
        (text) => finish(() => resolve(text)),
        (error: Error) => {
          mainError = error;
          if (!hedged) finish(() => reject(error));
          else if (spareFailed)
            finish(() => {
              markSlow();
              reject(error);
            });
        },
      );
    });
  },
};
