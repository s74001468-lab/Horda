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
  bodyBytes: 16 * 1024,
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

// ---------- ответы ----------

export const ProviderSchema = z.enum(['gigachat', 'yandex', 'rules']);
export type V12Provider = z.infer<typeof ProviderSchema>;

export const ParseResponseSchema = z.object({
  tasks: z.array(z.string()).max(V12_LIMITS.maxTasks),
  systems: z.array(z.string()),
  city: z.string().nullable(),
  industry: z.string().nullable(),
  loss: z.number().nonnegative().nullable(),
  provider: ProviderSchema,
  ms: z.number().int().nonnegative(),
});
export type ParseResponse = z.infer<typeof ParseResponseSchema>;

export const OkSchema = z.object({ ok: z.literal(true) });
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
  providers: z.object({ gigachat: z.boolean(), yandex: z.boolean() }),
});
