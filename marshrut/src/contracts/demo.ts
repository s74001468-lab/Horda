import { z } from 'zod';
import { ChannelSchema, RoleSchema, VerdictSchema } from './index';

/**
 * Демо-сценарий и он же эталон: фраза заказчика, ответы на уточняющие вопросы и ожидаемый результат.
 * На нём работают разбор без модели, проверка сида (npm run seed:check) и эталонный набор (npm run eval).
 * Команда доводит набор до десяти сценариев на фразах из интервью.
 */
export const DemoScenarioSchema = z.object({
  id: z.string(),
  title: z.string(),
  role: RoleSchema,
  industry_id: z.string(),
  channel: ChannelSchema,
  company_label: z.string(),
  phrase: z.string(),
  /** Ответы на вопросы, которые остались после разбора фразы: id вопроса и подписи выбранных вариантов */
  answers: z.array(z.object({ question_id: z.string(), labels: z.array(z.string()).min(1) })),
  expected: z.object({
    solution_id: z.string(),
    /** Что разбор обязан достать из самой фразы */
    from_phrase: z.object({
      hours_per_week: z.number().nullable(),
      kpi_baseline: z.number().nullable(),
      budget_rub: z.number().nullable(),
      deadline_weeks: z.number().nullable(),
      systems: z.array(z.string()),
    }),
    /** Сколько пунктов проверки ТЗ из шести закрыто после вопросов */
    quality_score: z.number().int().min(0).max(6),
    verdict: VerdictSchema,
    top_performer_id: z.string().nullable(),
  }),
});
export type DemoScenario = z.infer<typeof DemoScenarioSchema>;
