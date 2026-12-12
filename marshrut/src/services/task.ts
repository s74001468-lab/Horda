import {
  CARD_FIELDS,
  QUALITY_LABELS,
  QUALITY_MIN_TO_SEND,
  type BudgetFit,
  type Channel,
  type DiagnosticFacts,
  type EditableField,
  type Match,
  type Passport,
  type Performer,
  type Potential,
  type Quality,
  type QualityKey,
  type Role,
  type Solution,
  type TaskCard,
  type TaskText,
  type Verdict,
} from '../contracts';
import { MIN_BUDGET_RUB, MIN_DEADLINE_WEEKS, assessQuality, briefVerdict, budgetFit, missingItems, qualityScore } from '../core/brief';
import { editFact } from '../core/diagnostic';
import { maskPersonal } from '../core/mask';
import { pickCandidates } from '../core/matching';
import { estimateEffect, estimatePotential, improvementShare, kpiTarget, paybackMonths, type Effect } from '../core/potential';

/**
 * ТЗ и всё, что из него считается. В хранилище лежат только факты и тексты.
 * Цена проблемы, полнота ТЗ и вывод считаются при чтении, поэтому разойтись с фактами не могут.
 */

export interface TaskContext {
  id: string;
  session_id: string;
  role: Role;
  industry_id: string;
  channel: Channel;
  company_label: string | null;
  created_at?: string;
}

export function mainSolution(facts: DiagnosticFacts, catalog: Solution[]): Solution {
  const solution = catalog.find((item) => item.id === facts.solution_ids[0]);
  if (!solution) throw new Error(`В каталоге нет типа решения ${facts.solution_ids[0]}`);
  return solution;
}

// Сначала маска, потом обрезка: иначе почта, разрезанная границей, ляжет в хранилище без маски
const clean = (text: string, limit: number) => maskPersonal(text.trim().slice(0, limit * 4)).text.slice(0, limit);
const bounded = (value: number | null, max: number) => (value == null ? null : Math.max(0, Math.min(max, value)));
const positive = (value: number | null, max: number) => (value != null && value > 0 ? Math.min(max, value) : null);

/** Верхние границы чисел ТЗ: одни и те же для фактов из браузера и для правки на экране */
export const FACT_LIMITS: Record<EditableField, number> = {
  hours_per_week: 2_000,
  hourly_cost_rub: 100_000,
  error_cost_month_rub: 1_000_000_000,
  kpi_baseline: 1_000_000_000,
  budget_rub: 10_000_000_000,
  deadline_weeks: 520,
};

/** Поля, где ноль означает не знаю: от нуля нельзя посчитать цель, бюджет и срок */
export const MUST_BE_POSITIVE: EditableField[] = ['kpi_baseline', 'budget_rub', 'deadline_weeks'];

/**
 * Факты приходят из браузера, поэтому сервер им не верит: тексты режет и маскирует,
 * числа держит в границах, системы и типы решений оставляет только из каталога.
 * Возвращает null, если главного типа решения в каталоге нет.
 */
export function sanitizeFacts(facts: DiagnosticFacts, catalog: Solution[]): DiagnosticFacts | null {
  const solutionIds = facts.solution_ids.filter((id) => catalog.some((item) => item.id === id));
  const main = catalog.find((item) => item.id === solutionIds[0]);
  if (!main || solutionIds[0] !== facts.solution_ids[0]) return null;

  const sources: DiagnosticFacts['sources'] = {};
  for (const field of CARD_FIELDS) {
    const source = facts.sources[field];
    if (source) sources[field] = { source: source.source, evidence: clean(source.evidence, 200) };
  }
  return {
    process: clean(facts.process, 200),
    source_phrase: clean(facts.source_phrase ?? '', 1000),
    pain: clean(facts.pain, 300),
    hours_per_week: bounded(facts.hours_per_week, FACT_LIMITS.hours_per_week),
    people: facts.people == null ? null : Math.round(bounded(facts.people, 10_000) as number),
    hourly_cost_rub: bounded(facts.hourly_cost_rub, FACT_LIMITS.hourly_cost_rub),
    error_cost_month_rub: bounded(facts.error_cost_month_rub, FACT_LIMITS.error_cost_month_rub),
    systems: facts.systems.filter((system) => main.systems.includes(system)),
    // Процент больше ста, бюджет в один рубль и срок в долю недели считаются опечаткой: поле остаётся пустым
    kpi_baseline: positive(facts.kpi_baseline, main.kpi.unit === '%' ? 100 : FACT_LIMITS.kpi_baseline),
    budget_rub: facts.budget_rub != null && facts.budget_rub >= MIN_BUDGET_RUB ? Math.min(FACT_LIMITS.budget_rub, facts.budget_rub) : null,
    deadline_weeks:
      facts.deadline_weeks != null && facts.deadline_weeks >= MIN_DEADLINE_WEEKS
        ? Math.round(Math.min(FACT_LIMITS.deadline_weeks, facts.deadline_weeks))
        : null,
    solution_ids: solutionIds,
    sources,
  };
}

const kpiOf = (facts: DiagnosticFacts, solution: Solution): TaskCard['kpi'] => ({
  metric: solution.kpi.metric,
  unit: solution.kpi.unit,
  direction: solution.kpi.direction,
  baseline: facts.kpi_baseline,
  target:
    facts.kpi_baseline == null
      ? null
      : kpiTarget(facts.kpi_baseline, solution.kpi.direction, solution.kpi.target_change_pct),
  data_source: solution.kpi.data_source,
});

export function buildTaskCard(
  facts: DiagnosticFacts,
  text: TaskText,
  textBy: string,
  catalog: Solution[],
  ctx: TaskContext,
): TaskCard {
  const solution = mainSolution(facts, catalog);
  return {
    id: ctx.id,
    created_at: ctx.created_at ?? new Date().toISOString(),
    session_id: ctx.session_id,
    version: 1,
    role: ctx.role,
    industry_id: ctx.industry_id,
    channel: ctx.channel,
    company_label: ctx.company_label,
    title: text.title,
    summary: text.summary,
    kpi_wording: text.kpi_wording,
    text_by: textBy,
    facts,
    kpi: kpiOf(facts, solution),
    status: 'draft',
    sample_examples: [],
  };
}

/** Всё, что экран ТЗ показывает сверх сохранённых полей */
export interface CardView {
  solution: Pick<Solution, 'id' | 'title' | 'result' | 'sandbox_id' | 'price_range_rub' | 'duration_weeks'>;
  /** Цена проблемы в месяц */
  potential: Potential;
  /** Проверка качества ТЗ: шесть пунктов */
  quality: Quality;
  quality_score: number;
  /** Чего не хватает, в порядке проверки */
  missing: { key: QualityKey; label: string }[];
  /** Бюджет заказчика против ориентира цены из каталога */
  budget_fit: BudgetFit;
  budget_text: string;
  verdict: Verdict;
  verdict_title: string;
  /** Пояснение вывода человеческим языком */
  verdict_text: string;
  /** Экономический эффект при достижении цели и окупаемость вложений */
  effect: EffectView;
}

/**
 * Что получит заказчик деньгами и временем и за сколько вернёт вложения.
 * Окупаемость считается от бюджета заказчика. Пока бюджет не назван, от ориентира цены: выходит вилка.
 */
export interface EffectView extends Effect {
  /** По какому числу посчитана доля: цель по показателю или типичное улучшение из каталога */
  basis: 'target' | 'typical';
  payback_months: number | null;
  payback_range: { min: number; max: number } | null;
  /** Чем и по каким данным измеряется результат */
  measure: string;
}

/** Эффект для любой цели и любых вложений: ТЗ считает от своей цели и бюджета, заявка от цели и цены из предложения */
export function effectFor(task: TaskCard, solution: Solution, target: number | null, investRub: number | null): EffectView {
  const { baseline, direction, metric, data_source } = task.kpi;
  const share = improvementShare(baseline, target, direction, solution.kpi.target_change_pct);
  const effect = estimateEffect(task.facts, share);
  const low = paybackMonths(solution.price_range_rub.min, effect.month_rub);
  const high = paybackMonths(solution.price_range_rub.max, effect.month_rub);
  return {
    ...effect,
    basis: baseline != null && target != null ? 'target' : 'typical',
    payback_months: paybackMonths(investRub, effect.month_rub),
    payback_range: investRub == null && low != null && high != null ? { min: low, max: high } : null,
    measure: `${metric}: замер до начала работ и после сдачи. Источник данных: ${data_source.charAt(0).toLowerCase()}${data_source.slice(1)}.`,
  };
}

const rub = (value: number) => `${new Intl.NumberFormat('ru-RU').format(value)} ₽`;

const VERDICT_TITLE: Record<Verdict, string> = {
  ready: 'ТЗ готово: можно отправлять исполнителям',
  need_details: 'ТЗ почти готово: допишите пункты',
  it_diagnostics: 'Задача пока сырая: начните с консультации',
};

function verdictText(verdict: Verdict, score: number, missing: string[], warnings: string[]): string {
  const lack = missing.length > 0 ? ` Не хватает: ${missing.map((item) => item.toLowerCase()).join('; ')}.` : '';
  switch (verdict) {
    case 'ready':
      return `Закрыто ${score} из 6 пунктов проверки. Исполнителю хватит этого, чтобы назвать цену и срок.${lack}${warnings.map((item) => ` ${item}`).join('')}`;
    case 'need_details':
      return score >= QUALITY_MIN_TO_SEND
        ? `Закрыто ${score} из 6 пунктов, но в ТЗ нет ни масштаба в цифрах, ни показателя: по такому описанию исполнитель не оценит объём.${lack} Впишите часы, потери или текущее значение показателя сами или перешлите ТЗ сотруднику, который ведёт процесс.`
        : `Закрыто ${score} из 6 пунктов, для отправки нужно не меньше ${QUALITY_MIN_TO_SEND}.${lack} Впишите цифры сами или перешлите ТЗ сотруднику, который ведёт процесс.`;
    case 'it_diagnostics':
      return `Закрыто ${score} из 6 пунктов. По такому описанию исполнители ответят наугад.${lack} Запишитесь на консультацию Ассоциации: эксперт получит это описание и поможет довести его до ТЗ.`;
  }
}

function budgetText(fit: BudgetFit, solution: Solution): string {
  const range = `Похожие проекты стоят от ${rub(solution.price_range_rub.min)} до ${rub(solution.price_range_rub.max)}: это ориентир, цену назовёт исполнитель.`;
  switch (fit) {
    case 'unknown':
      return `Бюджет не назван. ${range}`;
    case 'below':
      return `Ваш бюджет ниже ориентира: исполнители могут предложить урезанный объём. ${range}`;
    case 'within':
      return `Ваш бюджет укладывается в ориентир. ${range}`;
    case 'above':
      return `Ваш бюджет выше ориентира: на него можно получить больше, чем типовой объём. ${range}`;
  }
}

export function cardView(task: TaskCard, catalog: Solution[]): CardView {
  const solution = mainSolution(task.facts, catalog);
  const quality = assessQuality(task.facts);
  const score = qualityScore(quality);
  const missing = missingItems(quality).map((key) => ({ key, label: QUALITY_LABELS[key] }));
  const verdict = briefVerdict(quality);
  const fit = budgetFit(task.facts.budget_rub, solution.price_range_rub);
  // Готовое ТЗ не прячет слабые места: бюджет ниже ориентира и срок короче обычного названы в выводе
  const warnings: string[] = [];
  if (fit === 'below') warnings.push('Бюджет ниже ориентира: ждите предложений с урезанным объёмом.');
  if (task.facts.deadline_weeks != null && task.facts.deadline_weeks < solution.duration_weeks.min) {
    warnings.push(`Срок короче обычного: такие проекты занимают от ${solution.duration_weeks.min} недель.`);
  }
  return {
    solution: {
      id: solution.id,
      title: solution.title,
      result: solution.result,
      sandbox_id: solution.sandbox_id,
      price_range_rub: solution.price_range_rub,
      duration_weeks: solution.duration_weeks,
    },
    potential: estimatePotential(task.facts),
    quality,
    quality_score: score,
    missing,
    budget_fit: fit,
    budget_text: budgetText(fit, solution),
    verdict,
    verdict_title: VERDICT_TITLE[verdict],
    verdict_text: verdictText(
      verdict,
      score,
      missing.map((item) => item.label),
      warnings,
    ),
    // Бюджет ниже ориентира цены в окупаемость не идёт: работа столько не стоит. Тогда остаётся вилка по ориентиру
    effect: effectFor(task, solution, task.kpi.target, fit === 'below' ? null : task.facts.budget_rub),
  };
}

/** Тексты ТЗ без модели и без рублей: числа показывает сам экран, поэтому текст не устаревает после правки */
export function plainTaskText(facts: DiagnosticFacts, solution: Solution): TaskText {
  const baseline = facts.kpi_baseline;
  const { metric, unit, direction, target_change_pct } = solution.kpi;
  const withUnit = (value: number) => `${new Intl.NumberFormat('ru-RU').format(value)}${unit === '%' ? '' : ' '}${unit}`;
  return {
    // Заголовок шаблона: тип задачи из каталога. Слова заказчика лежат в facts.process и показаны на экране отдельной строкой
    title: solution.title,
    summary: `${[facts.pain.trim().replace(/\.$/, ''), solution.result].filter(Boolean).join('. ')}.`,
    kpi_wording:
      baseline == null
        ? `${metric}: текущее значение нужно замерить и вписать в ТЗ.`
        : `${metric}: ${direction === 'decrease' ? 'снизить' : 'поднять'} с ${withUnit(baseline)} до ${withUnit(kpiTarget(baseline, direction, target_change_pct))}.`,
  };
}

/**
 * Правка числа заказчиком или сотрудником. Расчёт идёт теми же функциями, версия растёт.
 * Тексты пересобираются шаблоном: текст модели мог содержать число, которое после правки стало неверным.
 */
export function applyEdit(task: TaskCard, field: EditableField, value: number, who: string, catalog: Solution[]): TaskCard {
  // Границы те же, что у фактов из браузера: маршрут отвечает отказом раньше, здесь страховка
  const facts = editFact(task.facts, field, Math.max(0, Math.min(FACT_LIMITS[field], value)), who);
  const solution = mainSolution(facts, catalog);
  const text = plainTaskText(facts, solution);
  return {
    ...task,
    version: task.version + 1,
    facts,
    // Заголовок от модели остаётся, если в нём нет чисел: число после правки могло устареть
    title: /\d/.test(task.title) ? text.title : task.title,
    summary: text.summary,
    kpi_wording: text.kpi_wording,
    text_by: 'template',
    kpi: kpiOf(facts, solution),
  };
}

/** Кандидаты под ТЗ: три разные проверенные компании и вариант с парой */
export function matchesForTask(task: TaskCard, performers: Performer[], passports: Passport[]): Match[] {
  return pickCandidates(
    { id: task.id, industry_id: task.industry_id, systems: task.facts.systems, solution_ids: task.facts.solution_ids },
    performers,
    passports,
  );
}
