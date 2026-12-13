import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { LlmCall } from '../contracts';
import { deepseek } from './providers/deepseek';
import { gigachat } from './providers/gigachat';
import { yandex } from './providers/yandex';
import type { LLMProvider, LLMResult } from './types';

/**
 * Единая точка вызова модели. Импортируется только сервером: route handlers и сервисы.
 * Цепочка защиты, по порядку:
 * 1. Ответ проверяется контрактом (Zod). Не прошёл: один повтор с текстом ошибки.
 * 2. Таймаут одного вызова LLM_TIMEOUT_MS (8 секунд). Сеть, 429, 5xx и таймаут сразу ведут к следующему провайдеру.
 * 3. Общий бюджет действия LLM_BUDGET_MS (15 секунд) вместе с ожиданием в очереди.
 * 4. У каждого провайдера своя очередь: DeepSeek 6 одновременных вызовов, Яндекс 2, GigaChat 1.
 * 5. Кэш по узлу, версии промпта и нормализованному вводу. Кэш отдаётся раньше модели: повтор той же фразы даёт тот же разбор.
 *    LLM_CACHE_FIRST=off заставляет каждый раз идти к модели.
 * 6. Последняя ступень: шаблон от вызывающего кода с пометкой template. Числа при этом верны: их считает код.
 * Каждый вызов попадает в журнал: его показывает панель под капотом в кабинете оператора.
 */

const registry: Record<string, LLMProvider> = { deepseek, yandex, gigachat };
const DEFAULT_LIMITS: Record<string, number> = { deepseek: 6, yandex: 2, gigachat: 1 };
const LOG_SIZE = 200;
/** Потолок кэша ответов: старые записи уходят первыми */
const CACHE_MAX = 5000;

export class LLMError extends Error {}

export interface GenerateOptions<T> {
  /** Узел: phrase_parse, task_text, proposal_text, sandbox_run */
  node: string;
  /** Версия промпта узла. Смена версии сбрасывает кэш узла */
  version: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  /** Ответ без модели: шаблон по данным. Последняя ступень защиты */
  fallback: () => T;
  maxTokens?: number;
  /** false для пробы на своём тексте: ввод заказчика в кэш не попадает */
  cache?: boolean;
  /** Провайдеры, выключенные для этого вызова: переключатель отказа на демо */
  disabled?: string[];
  /** Подмена цепочки провайдеров, нужна тестам */
  providers?: LLMProvider[];
  /**
   * Проверка смысла поверх схемы: возвращает причину отказа или null.
   * Отклонённый ответ не кэшируется, модель получает причину и одну попытку исправиться.
   */
  check?: (data: T) => string | null;
  /** Сигнал ухода клиента: ждущий в очереди освобождает место, вызов модели прерывается */
  signal?: AbortSignal;
}

interface State {
  active: Record<string, number>;
  waiting: Record<string, (() => void)[]>;
  cache: Map<string, unknown>;
  log: LlmCall[];
  cacheOnly: boolean;
}

// Состояние живёт на globalThis: Next.js может загрузить модуль больше одного раза
const holder = globalThis as unknown as { __marshrutLlm?: State };
const state: State = (holder.__marshrutLlm ??= { active: {}, waiting: {}, cache: new Map(), log: [], cacheOnly: false });

// ---------- очередь по провайдерам ----------

const limitOf = (name: string): number =>
  Number(process.env[`LLM_CONCURRENCY_${name.toUpperCase()}`] ?? DEFAULT_LIMITS[name] ?? 1);
/** Сколько вызовов может ждать в очереди провайдера. Сверх этого ответ сразу без модели: человек не ждёт впустую */
const queueMax = (name: string): number => Number(process.env.LLM_QUEUE_MAX ?? Math.max(2, limitOf(name) * 2));
/** Сколько обычно длится один вызов провайдера. По этому числу решаем, успеет ли ждущий в очереди дождаться ответа */
const DEFAULT_CALL_MS: Record<string, number> = { deepseek: 3500, gigachat: 6500 };
const callMs = (name: string): number => Number(process.env[`LLM_CALL_MS_${name.toUpperCase()}`] ?? DEFAULT_CALL_MS[name] ?? 3000);
/** Сколько времени должно остаться в бюджете, чтобы звать провайдера: медленной запасной модели меньшего не хватит */
const DEFAULT_MIN_LEFT: Record<string, number> = { deepseek: 2500, gigachat: 6500 };
const minLeft = (name: string): number => Number(process.env[`LLM_MIN_LEFT_${name.toUpperCase()}`] ?? DEFAULT_MIN_LEFT[name] ?? 500);

async function withSlot<T>(name: string, waitMs: number, run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  state.active[name] ??= 0;
  state.waiting[name] ??= [];
  if (signal?.aborted) throw new Error('клиент ушёл до вызова модели');
  if (state.active[name] >= limitOf(name)) {
    // В очередь встаёт только тот, кто успеет: ждать ответа дольше своего бюджета бессмысленно, человек получит ответ без модели сразу
    const ahead = state.waiting[name].length;
    const expectedWait = (Math.floor(ahead / limitOf(name)) + 1) * callMs(name);
    if (ahead >= queueMax(name) || expectedWait + callMs(name) > waitMs) throw new Error('очередь к модели полна');
    await new Promise<void>((resolve, reject) => {
      const drop = (reason: string) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        state.waiting[name] = state.waiting[name].filter((item) => item !== release);
        reject(new Error(reason));
      };
      const onAbort = () => drop('клиент ушёл, место в очереди освобождено');
      const release = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve();
      };
      const timer = setTimeout(() => drop('очередь к модели занята дольше бюджета'), waitMs);
      signal?.addEventListener('abort', onAbort, { once: true });
      state.waiting[name].push(release);
    });
  }
  state.active[name] += 1;
  try {
    return await run();
  } finally {
    state.active[name] -= 1;
    state.waiting[name].shift()?.();
  }
}

// ---------- кэш и журнал ----------

const normalizeInput = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/** Системный промпт входит в ключ: он несёт роль и отрасль, ответ для другой роли из кэша брать нельзя */
export const cacheKey = (node: string, version: string, user: string, system = '') =>
  createHash('sha256').update(`${node}\n${version}\n${system}\n${normalizeInput(user)}`).digest('hex');

export const clearLLMCache = () => state.cache.clear();

/** Рубильник только кэш: модель не вызывается вовсе. Включает оператор, если квота кончилась во время показа */
export const setCacheOnly = (value: boolean) => {
  state.cacheOnly = value;
};
export const isCacheOnly = () => state.cacheOnly;

function remember(key: string, data: unknown) {
  state.cache.delete(key);
  state.cache.set(key, data);
  while (state.cache.size > CACHE_MAX) state.cache.delete(state.cache.keys().next().value as string);
}

function record(entry: Omit<LlmCall, 'at'>) {
  state.log.push({ at: new Date().toISOString(), ...entry });
  if (state.log.length > LOG_SIZE) state.log.splice(0, state.log.length - LOG_SIZE);
}

/** Последние вызовы модели, новые в конце. Текстов запросов в журнале нет */
export const llmLog = (): LlmCall[] => [...state.log];
export const clearLlmLog = () => {
  state.log.length = 0;
};

// ---------- разбор ответа ----------

/** Достаёт JSON из текста модели: снимает ограду Markdown и берёт участок от первой { до последней } */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) throw new LLMError('В ответе модели нет JSON-объекта');
  return JSON.parse(candidate.slice(start, end + 1));
}

/** Цепочка из LLM_PROVIDERS. Значение mock выключает модели: так работают ноутбуки команды и тесты */
function configuredChain(): LLMProvider[] {
  return (process.env.LLM_PROVIDERS ?? 'deepseek,gigachat,yandex')
    .split(',')
    .map((name) => registry[name.trim()])
    .filter((provider): provider is LLMProvider => provider != null && provider.isConfigured());
}

const issuesText = (error: z.ZodError) =>
  error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || 'корень'}: ${issue.message}`)
    .join('; ');

export async function generateJson<T>(options: GenerateOptions<T>): Promise<LLMResult<T>> {
  const started = Date.now();
  const useCache = options.cache !== false && process.env.LLM_CACHE !== 'off';
  const key = cacheKey(options.node, options.version, options.user, options.system);
  let attempts = 0;

  const fromCache = (): LLMResult<T> => {
    record({ node: options.node, provider: 'cache', ms: Date.now() - started, attempt: 1, schema_ok: true, cache_hit: true, error: null });
    return { data: state.cache.get(key) as T, provider: 'cache', ms: Date.now() - started, attempts };
  };
  const fromTemplate = (reason: string): LLMResult<T> => {
    // В журнал службы: узел и причина. Ключей и текста пользователя здесь нет
    // Пустая цепочка от вызывающего кода (лимит, запрос без куки) это решение, а не сбой: не шумим
    if (!(options.providers && options.providers.length === 0)) console.warn('[llm]', options.node, 'template', attempts, reason);
    record({ node: options.node, provider: 'template', ms: Date.now() - started, attempt: 1, schema_ok: true, cache_hit: false, error: reason });
    return { data: options.schema.parse(options.fallback()), provider: 'template', ms: Date.now() - started, attempts };
  };

  const cached = useCache && state.cache.has(key);
  // Выключенный провайдер сильнее кэша: иначе на показе отказа основной модели вместо запасной ответит кэш
  const cacheFirst = process.env.LLM_CACHE_FIRST !== 'off' && !options.disabled?.length;
  if (cached && (state.cacheOnly || cacheFirst)) return fromCache();
  if (state.cacheOnly) return fromTemplate('включён режим только кэш');

  const jsonSchema = z.toJSONSchema(options.schema) as Record<string, unknown>;
  delete jsonSchema.$schema;
  const system =
    `${options.system}\n\n` +
    'Верни только один JSON-объект без пояснений и без Markdown. Схема ответа (JSON Schema):\n' +
    JSON.stringify(jsonSchema);

  const chain = (options.providers ?? configuredChain()).filter((provider) => !options.disabled?.includes(provider.name));
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? 8_000);
  // Бюджет узла можно задать отдельно: разбор фразы человек ждёт на экране, ему нужен ответ быстрее, чем брифу
  const deadline = started + Number(process.env[`LLM_BUDGET_MS_${options.node.toUpperCase()}`] ?? process.env.LLM_BUDGET_MS ?? 15_000);
  let lastError = chain.length === 0 ? 'нет настроенных провайдеров' : 'провайдеры не ответили';

  providers: for (const provider of chain) {
    // Свой лимит провайдера в минуту исчерпан: в сеть не идём, попытку не считаем, сразу к следующему
    if (provider.ready && !provider.ready()) {
      lastError = `${provider.name}: лимит запросов в минуту исчерпан`;
      continue;
    }
    let user = options.user;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const left = deadline - Date.now();
      if (left < 500) {
        lastError = 'кончился бюджет времени';
        break providers;
      }
      if (left < minLeft(provider.name)) {
        lastError = `${provider.name}: не осталось времени на вызов`;
        break;
      }
      let callStarted = Date.now();
      const entry = { node: options.node, provider: provider.name, attempt, cache_hit: false };
      try {
        const text = await withSlot(
          provider.name,
          left,
          () => {
            // После очереди времени на ответ уже нет: в сеть не идём, лимит провайдера и попытку не тратим
            if (deadline - Date.now() < minLeft(provider.name)) throw new Error(`${provider.name}: после очереди не осталось времени на вызов`);
            // Попытка считается, только когда место в очереди получено и модель действительно зовётся
            attempts += 1;
            callStarted = Date.now();
            const timeout = AbortSignal.timeout(Math.max(500, Math.min(timeoutMs, deadline - Date.now())));
            return provider.complete({
              system,
              user,
              jsonSchema,
              maxTokens: options.maxTokens ?? 600,
              signal: options.signal ? AbortSignal.any([timeout, options.signal]) : timeout,
            });
          },
          options.signal,
        );
        const parsed = options.schema.safeParse(extractJson(text));
        const refusal = parsed.success ? (options.check?.(parsed.data) ?? null) : `схема: ${issuesText(parsed.error)}`;
        if (parsed.success && refusal == null) {
          if (useCache) remember(key, parsed.data);
          record({ ...entry, ms: Date.now() - callStarted, schema_ok: true, error: null });
          return { data: parsed.data, provider: provider.name, ms: Date.now() - started, attempts };
        }
        lastError = parsed.success ? `проверка: ${refusal}` : (refusal as string);
        console.warn('[llm]', options.node, provider.name, attempt, lastError);
        record({ ...entry, ms: Date.now() - callStarted, schema_ok: false, error: lastError });
        user =
          `${options.user}\n\nПредыдущий ответ не прошёл проверку: ${lastError}. ` +
          'Верни только исправленный JSON по схеме.';
      } catch (error) {
        lastError = (error as Error).message.slice(0, 200);
        console.warn('[llm]', options.node, provider.name, attempt, lastError);
        record({ ...entry, ms: Date.now() - callStarted, schema_ok: false, error: lastError });
        // Сеть, квота, ключ, таймаут: сразу к следующему провайдеру. Кривой JSON: один повтор
        if (options.signal?.aborted) break providers;
        if (!(error instanceof SyntaxError) && !(error instanceof LLMError)) break;
        user = `${options.user}\n\nПредыдущий ответ не был корректным JSON. Верни только JSON по схеме.`;
      }
    }
  }

  if (cached) return fromCache();
  return fromTemplate(lastError);
}

/** Какие провайдеры настроены. Для /api/health и для проверки перед показом */
export function providersStatus(): Record<string, boolean> {
  return Object.fromEntries(Object.entries(registry).map(([name, provider]) => [name, provider.isConfigured()]));
}
