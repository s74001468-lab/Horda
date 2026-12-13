import { z } from 'zod';

/**
 * Договор между сайтом версии 12 и сервером: docs/work/API-v12.md.
 * Меняешь форму данных: сначала правь договор, потом эти схемы. Клиент пишется по тому же файлу.
 */

export const V12_LIMITS = {
  text: 2000,
  favorites: 200,
  favoriteId: 60,
  /** Снимок запроса до 200 КБ */
  snapshotBytes: 200 * 1024,
  /** Тело остальных маршрутов: с запасом под поля и разметку JSON */
  bodyBytes: 32 * 1024,
  maxTasks: 4,
  eventThrottleMs: 30_000,
} as const;

/** Шаги воронки в порядке пути. engineer_lead пишет только сервер, при заявке на разбор */
export const V12_EVENT_TYPES = [
  'visit',
  'sector_entered',
  'describe_started',
  'tasks_shown',
  'brief_ready',
  'performers_clicked',
  'contact_entered',
  'performers_shown',
  'performer_chosen',
  'fav_added',
] as const;
export const V12_FUNNEL_STEPS = [...V12_EVENT_TYPES, 'engineer_lead'] as const;
export type V12FunnelStep = (typeof V12_FUNNEL_STEPS)[number];

const IndustryIdSchema = z.string().min(1).max(40).nullable();

// ---------- запросы ----------

export const ParseBodySchema = z.object({
  text: z.string().trim().min(1).max(V12_LIMITS.text),
  industry: IndustryIdSchema.optional().default(null),
});
export type ParseBody = z.infer<typeof ParseBodySchema>;

export const FavoritesBodySchema = z.object({
  ids: z.array(z.string().min(1).max(V12_LIMITS.favoriteId)).max(V12_LIMITS.favorites),
});

export const RequestBodySchema = z.object({
  snapshot: z.record(z.string(), z.unknown()),
});
export type RequestSnapshot = Record<string, unknown>;

export const LeadBodySchema = z.object({
  kind: z.literal('engineer'),
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(5).max(30),
  company: z.string().trim().max(120).optional().default(''),
});
export type LeadBody = z.infer<typeof LeadBodySchema>;

export const EventBodySchema = z.object({
  type: z.enum(V12_EVENT_TYPES),
  industry: IndustryIdSchema.optional().default(null),
});

/** Сжатый бриф для формулировки сути и пояснений к командам. Всё, кроме потерь, словами сайта */
const Short = (max: number) => z.string().trim().max(max);
const Opt = (max: number) => Short(max).nullable().optional().default(null);

/** Карточка компании по её сайту: пределы длины */
export const SITE_NAME = 60;
export const SITE_ABOUT = 160;
export const BriefInputSchema = z.object({
  text: Short(V12_LIMITS.text).optional().default(''),
  industry: Opt(120),
  task: Short(200).min(1),
  also: z.array(Short(200)).max(6).optional().default([]),
  answers: z.array(z.object({ q: Short(200), a: Short(400) })).max(6).optional().default([]),
  budget: Opt(120),
  start: Opt(120),
  company: z
    .object({ name: Opt(120), size: Opt(60), role: Opt(120), position: Opt(120), /** Чем занимается компания: одна фраза с её сайта */ about: Opt(SITE_ABOUT) })
    .optional()
    .default({ name: null, size: null, role: null, position: null, about: null }),
  loss: z.number().nonnegative().max(1e10).nullable().optional().default(null),
});
export type BriefInput = z.infer<typeof BriefInputSchema>;
export const BriefBodySchema = BriefInputSchema;

export const MatchCandidateSchema = z.object({
  id: z.string().min(1).max(V12_LIMITS.favoriteId),
  name: Short(120).min(1),
  about: Opt(400),
  /** До трёх проектов команды одной строкой: клиент, показатель было и стало, итог */
  project: Opt(900),
  match: z.number().int().min(0).max(100).nullable().optional().default(null),
});
export type MatchCandidate = z.infer<typeof MatchCandidateSchema>;
export const MatchBodySchema = BriefInputSchema.extend({
  candidates: z.array(MatchCandidateSchema).min(1).max(6),
});
export type MatchBody = z.infer<typeof MatchBodySchema>;

/** Пределы вопроса под нишу заказчика: заголовок, подпись строки брифа, подсказка, вариант ответа */
export const QUESTION_LIMITS = { h: 90, lab: 28, hint: 90, option: 48, options: 4, minOptions: 3 } as const;
export const QUESTION_KEYS = ['scope', 'scale', 'goal'] as const;
export type QuestionKey = (typeof QUESTION_KEYS)[number];

/** Типовой вопрос банка сайта: по нему модель понимает, что именно нужно узнать */
export const BaseQuestionSchema = z.object({
  key: z.enum(QUESTION_KEYS),
  h: Short(200).min(1),
  lab: Short(60).optional().default(''),
  type: z.enum(['multi', 'single']),
  o: z.array(Short(120)).max(6).optional().default([]),
});
export type BaseQuestion = z.infer<typeof BaseQuestionSchema>;

export const QuestionsBodySchema = z.object({
  text: Short(V12_LIMITS.text).optional().default(''),
  industry: Opt(120),
  /** Чем занимается компания словами заказчика: птицефабрика, автосервис */
  niche: Opt(80),
  task: Short(200).min(1),
  sub: Opt(200),
  base: z.array(BaseQuestionSchema).min(1).max(3),
});
export type QuestionsBody = z.infer<typeof QuestionsBodySchema>;

// ---------- ответы ----------

export const ProviderSchema = z.enum(['deepseek', 'gigachat', 'yandex', 'rules']);
export type V12Provider = z.infer<typeof ProviderSchema>;

export const CARD_LIMITS = { cards: 3, label: 60, sub: 84, niche: 60 } as const;
/** Карточка задачи: id типа работ из каталога (по нему подбираются команды) и подписи словами заказчика */
export const TaskCardSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().min(1).max(CARD_LIMITS.label),
  sub: z.string().max(CARD_LIMITS.sub),
  /** Точного типа работ в каталоге нет, выбран ближайший по способу: типовую цену, срок и окупаемость сайт не показывает */
  near: z.boolean(),
});
export type TaskCard = z.infer<typeof TaskCardSchema>;

export const ParseResponseSchema = z.object({
  tasks: z.array(z.string()).max(V12_LIMITS.maxTasks),
  systems: z.array(z.string()),
  city: z.string().nullable(),
  industry: z.string().nullable(),
  loss: z.number().nonnegative().nullable(),
  /** Задачи словами заказчика. Только от модели: без неё пустой список, сайт показывает свои карточки */
  cards: z.array(TaskCardSchema).max(CARD_LIMITS.cards),
  /** Чем занимается компания словами заказчика. Только от модели */
  niche: z.string().max(CARD_LIMITS.niche).nullable(),
  /** Модель прочитала описание и рабочей задачи в нём не нашла: запрос не по адресу. Задачи и карточки тогда пустые */
  off: z.boolean().optional().default(false),
  provider: ProviderSchema,
  ms: z.number().int().nonnegative(),
});
export type ParseResponse = z.infer<typeof ParseResponseSchema>;

export const BRIEF_LIST_LIMITS = { items: 3, insight: 200, question: 160 } as const;

export const SPEC_LIMIT = 220;
export const BriefSpecSchema = z.object({
  now: z.string().min(1).max(SPEC_LIMIT),
  need: z.string().min(1).max(SPEC_LIMIT),
  done: z.string().min(1).max(SPEC_LIMIT),
});
export type BriefSpec = z.infer<typeof BriefSpecSchema>;

export const BriefResponseSchema = z.object({
  summary: z.string().max(500).nullable(),
  /** Наблюдения про эту компанию. Без модели пустой список */
  insights: z.array(z.string().max(BRIEF_LIST_LIMITS.insight)).max(BRIEF_LIST_LIMITS.items),
  /** Что спросить у команд на первом разговоре. Без модели пустой список */
  questions: z.array(z.string().max(BRIEF_LIST_LIMITS.question)).max(BRIEF_LIST_LIMITS.items),
  /** Постановка для исполнителя: как сейчас, что нужно, по чему поймём, что готово. Без модели null */
  spec: BriefSpecSchema.nullable(),
  provider: ProviderSchema,
  ms: z.number().int().nonnegative(),
});
export type BriefResponse = z.infer<typeof BriefResponseSchema>;

export const MatchResponseSchema = z.object({
  pick: z.string().nullable(),
  reasons: z.record(z.string(), z.string().max(200)),
  provider: ProviderSchema,
  ms: z.number().int().nonnegative(),
});
export type MatchResponse = z.infer<typeof MatchResponseSchema>;

export const V12QuestionSchema = z.object({
  key: z.enum(QUESTION_KEYS),
  /** Простой текст без разметки */
  h: z.string().min(1).max(QUESTION_LIMITS.h),
  /** Подстрока h, которую сайт выделяет цветом */
  mark: z.string().nullable(),
  lab: z.string().min(1).max(QUESTION_LIMITS.lab),
  hint: z.string().max(QUESTION_LIMITS.hint).nullable(),
  o: z.array(z.string().min(1).max(QUESTION_LIMITS.option)).min(QUESTION_LIMITS.minOptions).max(QUESTION_LIMITS.options),
  /** Варианты, которые прямо следуют из описания заказчика. Подмножество o */
  picked: z.array(z.string()),
});
export type V12Question = z.infer<typeof V12QuestionSchema>;

/** Вопросы под нишу заказчика. Без модели пустой список: сайт оставляет вопросы своего банка */
export const QuestionsResponseSchema = z.object({
  questions: z.array(V12QuestionSchema).max(QUESTION_KEYS.length),
  provider: ProviderSchema,
  ms: z.number().int().nonnegative(),
});
export type QuestionsResponse = z.infer<typeof QuestionsResponseSchema>;

export const OkSchema =z.object({ ok: z.literal(true) });
export const ErrorSchema = z.object({ error: z.string() });

export const MeResponseSchema = z.object({
  favorites: z.array(z.string()),
  request: z.record(z.string(), z.unknown()).nullable(),
  requestAt: z.string().nullable(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const FunnelStepSchema = z.object({
  type: z.enum(V12_FUNNEL_STEPS),
  events: z.number().int().nonnegative(),
  visitors: z.number().int().nonnegative(),
});
export const FunnelResponseSchema = z.object({
  since: z.string(),
  steps: z.array(FunnelStepSchema),
});
export type FunnelResponse = z.infer<typeof FunnelResponseSchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  store: z.enum(['postgres', 'memory']),
  /** Настроена ли языковая модель. Названия моделей наружу не отдаются */
  model: z.boolean(),
  speech: z.boolean(),
});

// ---------- карточка компании по сайту ----------

/** Запрос: то, что человек ввёл в поле Название или сайт компании. Не адрес сайта: ответ found false */
export const SiteBodySchema = z.object({ url: z.string().trim().min(3).max(200) });
export type SiteBody = z.infer<typeof SiteBodySchema>;

export const SiteResponseSchema = z.object({
  /** Страница загрузилась, и по ней понятно, что это за компания */
  found: z.boolean(),
  /** Имя сайта без схемы и пути, как его показать человеку */
  host: z.string().max(120),
  name: z.string().max(SITE_NAME),
  about: z.string().max(SITE_ABOUT),
  /** id отрасли из сида или null */
  industry: z.string().max(60).nullable(),
  city: z.string().max(60).nullable(),
  /** Почему не прочитали: closed (сайт закрыт защитой от роботов или не отвечает на запросы из-за границы), empty (на странице нет текста) */
  why: z.enum(['closed', 'empty']).nullable().optional().default(null),
  provider: ProviderSchema,
  ms: z.number().nonnegative(),
});
export type SiteResponse = z.infer<typeof SiteResponseSchema>;

