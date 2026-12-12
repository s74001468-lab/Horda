import {
  QUALITY_KEYS,
  QUALITY_MIN_FOR_BRIEF,
  QUALITY_MIN_TO_SEND,
  type BudgetFit,
  type DiagnosticFacts,
  type Quality,
  type QualityKey,
  type RubRange,
  type Verdict,
} from '../contracts';

/**
 * Проверка качества ТЗ. Эксперт отрасли назвал главную беду исполнителя: заказчик приходит с ТЗ ни о чём.
 * Площадка проверяет ТЗ сама по шести пунктам, каждый пункт считает код.
 * Цен площадка не назначает: бюджет называет заказчик, каталог даёт только ориентир.
 */

/** Нижние границы осмысленных значений: меньше них пункт проверки не закрывается, а правка получает отказ */
export const MIN_BUDGET_RUB = 10_000;
export const MIN_DEADLINE_WEEKS = 1;

export function assessQuality(
  facts: Pick<
    DiagnosticFacts,
    'process' | 'hours_per_week' | 'error_cost_month_rub' | 'kpi_baseline' | 'systems' | 'budget_rub' | 'deadline_weeks'
  >,
): Quality {
  // Ноль и заведомо невозможное значение пункт не закрывают: ноль часов это не масштаб, бюджет в один рубль это не бюджет
  return {
    problem_described: facts.process.trim().length >= 10,
    has_numbers: (facts.hours_per_week ?? 0) > 0 || (facts.error_cost_month_rub ?? 0) > 0,
    kpi_measurable: (facts.kpi_baseline ?? 0) > 0,
    data_named: facts.systems.length > 0,
    budget_named: (facts.budget_rub ?? 0) >= MIN_BUDGET_RUB,
    deadline_named: (facts.deadline_weeks ?? 0) >= MIN_DEADLINE_WEEKS,
  };
}

export const qualityScore = (quality: Quality): number => QUALITY_KEYS.filter((key) => quality[key]).length;

/** Каких пунктов не хватает, в порядке проверки */
export const missingItems = (quality: Quality): QualityKey[] => QUALITY_KEYS.filter((key) => !quality[key]);

/** В ТЗ есть содержание: масштаб в цифрах или показатель с текущим значением. Без них исполнитель не оценит объём */
export const hasSubstance = (quality: Quality): boolean => quality.has_numbers || quality.kpi_measurable;

/**
 * Вывод по ТЗ. Готово: закрыто не меньше четырёх пунктов и среди них есть масштаб или показатель.
 * Одних системы, бюджета и срока мало: это и есть ТЗ ни о чём, на которое жалуются исполнители.
 * Три пункта или нет содержания: дописать. Меньше трёх: задача сырая, заказчику полезнее консультация Ассоциации.
 */
export function briefVerdict(quality: Quality): Verdict {
  const score = qualityScore(quality);
  if (score >= QUALITY_MIN_TO_SEND && hasSubstance(quality)) return 'ready';
  if (score >= QUALITY_MIN_FOR_BRIEF) return 'need_details';
  return 'it_diagnostics';
}

/** Бюджет заказчика против ориентира цены из каталога */
export function budgetFit(budgetRub: number | null, range: RubRange): BudgetFit {
  if (budgetRub == null) return 'unknown';
  if (budgetRub < range.min) return 'below';
  if (budgetRub > range.max) return 'above';
  return 'within';
}
