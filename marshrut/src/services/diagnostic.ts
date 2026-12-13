import {
  PhraseParseSchema,
  ROLE_LABELS,
  TaskTextSchema,
  type DiagnosticFacts,
  type Industry,
  type PhraseParse,
  type Role,
  type Solution,
  type TaskText,
} from '../contracts';
import { factsFromPhrase, systemStem } from '../core/diagnostic';
import { INPUT_LIMITS, clip, maskPersonal } from '../core/mask';
import { WEEKS_PER_MONTH, kpiTarget } from '../core/potential';
import { generateJson } from '../llm';
import type { LLMProvider } from '../llm/types';
import { plainTaskText, type CardView } from './task';

/**
 * Два узла модели. Первый разбирает свободную фразу заказчика: жалобу своими словами или готовую задачу. Второй пишет тексты ТЗ.
 * Вопросы задаёт код (src/core/diagnostic.ts), числа считает код (src/core/potential.ts), полноту ТЗ проверяет код (src/core/brief.ts).
 * У обоих узлов есть ответ без модели: разбор по словарю каталога и шаблон текста.
 */

export const PROMPT_VERSION = { phrase_parse: 'v2', task_text: 'v2' } as const;

export interface ModelDeps {
  providers?: LLMProvider[];
  disabled?: string[];
  /** Сигнал ухода клиента: request.signal маршрута */
  signal?: AbortSignal;
}

// ---------- узел 1: разбор фразы ----------

export function phraseSystemPrompt(catalog: Solution[], industry: Industry | null, role: Role): string {
  const lines = catalog.map(
    (solution) =>
      `- ${solution.id}: ${solution.title}. Боль: ${solution.pain}. Показатель результата: ${solution.kpi.metric}, ${solution.kpi.unit}. Системы: ${solution.systems.join(', ')}`,
  );
  return [
    'Ты разбираешь обращение руководителя компании: это жалоба на рабочий процесс своими словами или уже сформулированная задача. Отвечаешь только JSON по схеме.',
    `Собеседник: ${ROLE_LABELS[role].toLowerCase()}${industry ? `, отрасль: ${industry.name}` : ''}.`,
    'Правила:',
    '1. understood = false, если во фразе нет рабочей задачи компании: приветствие, вопрос о сервисе, бессмыслица, желание внедрить ИИ без указания процесса.',
    '2. process и pain пиши простым языком бизнеса, без слов ИИ, нейросеть, автоматизация, агент.',
    '3. solution_main и solution_alt выбирай только из каталога ниже, по id. Если второго подходящего нет, верни пустую строку.',
    '4. Число вноси, только если оно названо во фразе. Тогда ставь признак *_known = true и приводи дословную цитату из фразы.',
    '5. Ничего не досчитывай и не предполагай. Нет числа во фразе: *_known = false, число 0, цитата пустая.',
    '6. Часы в месяц переводи в часы в неделю делением на 4,33, цитату приводи исходную.',
    '7. kpi_baseline это текущее значение показателя результата для solution_main, в его единицах.',
    '8. systems: только системы из списка solution_main, названные во фразе, через запятую.',
    '9. budget_rub это бюджет проекта в рублях, deadline_weeks это срок в неделях (месяц считай за 4 недели). Вноси их, только если они названы.',
    'Каталог типов решений:',
    ...lines,
  ].join('\n');
}

const NUMERALS: Record<string, number> = {
  один: 1, одна: 1, два: 2, две: 2, двое: 2, три: 3, трое: 3, четыре: 4, четверо: 4, пять: 5, пятеро: 5,
  шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10,
};
const PEOPLE_NOUN = '(?:человек|сотрудник|менеджер|администратор|бухгалтер|оператор|специалист|контрол[её]р|мастер|рабоч)[а-яё]*';

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Ключевое слово засчитывается только с начала слова: чат не находится в слове распечатываем */
const hasKeyword = (text: string, word: string) => new RegExp(`(?<![а-яa-z0-9])${escapeRe(word)}`, 'i').test(text);
const toNumber = (value: string) => Number(value.replace(',', '.'));

/**
 * Разбор фразы без модели: тип решения по словарю каталога, числа регулярными выражениями.
 * На нём работают ноутбуки команды, тесты и последняя ступень защиты на показе.
 * Число берётся только рядом с опорным словом своего поля: оборот не становится потерями, желаемая цель не становится
 * текущим значением. Чего разбор не понял, о том спросит вопрос.
 */
export function mockParse(phrase: string, catalog: Solution[], industryId: string | null = null): PhraseParse {
  const text = phrase.toLowerCase().replace(/ё/g, 'е');
  // При равном счёте выигрывает тип, заявленный для отрасли заказчика, затем порядок каталога
  const fits = (solution: Solution) =>
    industryId == null ? 0 : solution.industries.includes(industryId) ? 2 : solution.industries.length === 0 ? 1 : 0;
  const scored = catalog
    .map((solution, index) => ({
      solution,
      index,
      score: solution.keywords.filter((word) => hasKeyword(text, word.toLowerCase().replace(/ё/g, 'е'))).length,
    }))
    .sort((a, b) => b.score - a.score || fits(b.solution) - fits(a.solution) || a.index - b.index);
  const main = scored[0];
  const alt = scored[1];
  const understood = phrase.trim().length >= 15 && main.score > 0;

  // Первое предложение без приветствия. Точка внутри числа (1.5 млн) предложение не рвёт
  const process = phrase
    .replace(/^\s*(?:добрый\s+(?:день|вечер)|доброе\s+утро|здравствуйте|привет)[!.,]*\s*/i, '')
    .split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z])/)[0]
    .trim()
    .replace(/[.!?]+$/, '')
    .slice(0, 140);

  const result: PhraseParse = {
    understood,
    process,
    pain: main.solution.pain,
    solution_main: main.solution.id,
    solution_alt: alt && alt.score > 0 ? alt.solution.id : '',
    hours_known: false,
    hours_per_week: 0,
    hours_quote: '',
    people_known: false,
    people: 0,
    people_quote: '',
    error_cost_known: false,
    error_cost_month_rub: 0,
    error_quote: '',
    baseline_known: false,
    kpi_baseline: 0,
    baseline_quote: '',
    budget_known: false,
    budget_rub: 0,
    budget_quote: '',
    deadline_known: false,
    deadline_weeks: 0,
    deadline_quote: '',
    systems: main.solution.systems.filter((system) => text.includes(systemStem(system))).join(', '),
  };
  if (!understood) return result;

  const kpi = main.solution.kpi;
  const setBaseline = (value: number, quote: string) => {
    result.baseline_known = true;
    result.kpi_baseline = value;
    result.baseline_quote = quote;
  };

  // Часы берём только с периодом: 30 часов в неделю. Просто 1,5 часа это не объём работы
  const hours = phrase.match(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*час(?:а|ов)?\s+в\s+(неделю|месяц|день)/i);
  if (hours) {
    const value = toNumber(hours[1]);
    const period = hours[2].toLowerCase();
    const perWeek = period === 'месяц' ? Math.round(value / WEEKS_PER_MONTH) : period === 'день' ? value * 5 : value;
    // Часы простоя оборудования это показатель, а не время людей: в стоимость времени они не идут
    const machineHours = kpi.unit === 'ч' && /просто/i.test(kpi.metric);
    if (!machineHours) {
      result.hours_known = true;
      result.hours_per_week = perWeek;
      result.hours_quote = hours[0];
    }
    if (kpi.unit === 'ч') {
      const kpiPeriod = /в месяц/i.test(kpi.metric) ? 'месяц' : /в неделю/i.test(kpi.metric) ? 'неделю' : null;
      if (kpiPeriod === period) setBaseline(value, hours[0]);
      else if (!machineHours && kpiPeriod === 'месяц') setBaseline(Math.round(perWeek * WEEKS_PER_MONTH), hours[0]);
      else if (!machineHours && kpiPeriod === 'неделю') setBaseline(perWeek, hours[0]);
    }
  }

  // Минуты и проценты: число после слов за, до и на это цель или изменение, а не текущее значение
  if (kpi.unit === 'мин') {
    const minutes =
      phrase.match(/(?<!(?:за|до)\s)(?<![\d.,])(\d+)\s*мин(?:ут[а-яё]*|\.)?(?![а-яё])/i) ?? phrase.match(/минут\s+(\d+)/i);
    if (minutes) setBaseline(Number(minutes[1]), minutes[0]);
  }
  if (kpi.unit === '%') {
    const percent = phrase.match(/(?<!(?:на|до)\s)(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(?:%|процент[а-яё]*)/i);
    if (percent && toNumber(percent[1]) <= 100) setBaseline(toNumber(percent[1]), percent[0]);
  }

  // Деньги. Потери: сумма в месяц рядом со словом о потерях. Оборот, выручка и абонплата потерями не считаются
  const money = (value: string, unit: string) => Math.round(toNumber(value) * (/^млн|^миллион/i.test(unit) ? 1_000_000 : 1_000));
  const MONEY = '(\\d+(?:[.,]\\d+)?)\\s*(тыс[а-яё.]*|млн|миллион[а-яё]*)';
  const PER_MONTH = '(?:\\s*(?:₽|руб[а-яё.]*))?\\s+в\\s+месяц';
  const LOSS_WORD =
    '(?:теря|убыт|съеда|списыва|списани|штраф|возврат|рекламаци|претензи|недополуч|упуска|обход[яи]тся|простои\\s+стоят|простой\\s+стоит)';
  const lossesAfter = phrase.match(new RegExp(`${LOSS_WORD}(?:(?!бюджет)[^.;]){0,40}?${MONEY}${PER_MONTH}`, 'i'));
  const lossesBefore = phrase.match(new RegExp(`${MONEY}${PER_MONTH}\\s+(?:потер|убытк|недополуч)`, 'i'));
  const losses = lossesAfter ?? lossesBefore;
  if (losses) {
    // Цитата начинается с числа: значок на экране показывает сумму, а не полфразы
    const quote = losses[0].match(new RegExp(`${MONEY}${PER_MONTH}`, 'i'));
    result.error_cost_known = true;
    result.error_cost_month_rub = money(losses[1], losses[2]);
    result.error_quote = quote ? quote[0] : losses[0];
  }
  const budget = phrase.match(new RegExp(`бюджет[а-яё]*\\s+(?:до\\s+|около\\s+|примерно\\s+|в\\s+)?${MONEY}`, 'i'));
  if (budget) {
    result.budget_known = true;
    result.budget_rub = money(budget[1], budget[2]);
    result.budget_quote = budget[0];
  }

  // Срок: за два месяца, в течение 6 недель, срок 3 месяца, за полгода. За 3 месяца потеряли это не срок
  const numerals = Object.keys(NUMERALS).join('|');
  const deadline = phrase.match(
    new RegExp(
      `(?<![а-яё])(?:за|срок[а-яё]*|в течение)\\s+(\\d+|${numerals})\\s+(недел[а-яё]*|месяц[а-яё]*)(?![а-яё])(?!\\s+(?:потеряли|назад|простоя|до\\s))`,
      'i',
    ),
  );
  const span = phrase.match(/(?<![а-яё])(?:за|в течение)\s+(полгода|квартал|год)(?![а-яё])/i);
  if (deadline) {
    const count = NUMERALS[deadline[1].toLowerCase()] ?? Number(deadline[1]);
    result.deadline_known = true;
    result.deadline_weeks = /^месяц/i.test(deadline[2]) ? count * 4 : count;
    result.deadline_quote = deadline[0];
  } else if (span) {
    result.deadline_known = true;
    result.deadline_weeks = { полгода: 26, квартал: 13, год: 52 }[span[1].toLowerCase() as 'полгода' | 'квартал' | 'год'];
    result.deadline_quote = span[0];
  }

  // Люди: 5 рабочих дней это не пять человек
  const people = phrase.match(new RegExp(`(\\d+|${numerals})\\s+${PEOPLE_NOUN}(?![а-яё])(?!\\s+(?:дн|смен|час))`, 'i'));
  if (people) {
    const raw = people[1].toLowerCase();
    result.people_known = true;
    result.people = NUMERALS[raw] ?? Number(raw);
    result.people_quote = people[0];
  }
  return result;
}

export interface ParseInput {
  phrase: string;
  role: Role;
  industry: Industry | null;
}

export interface ParseResult {
  understood: boolean;
  facts: DiagnosticFacts | null;
  /** Кто разобрал фразу: имя провайдера, cache или template */
  provider: string;
  ms: number;
  /** Сколько личных данных закрыто до вызова модели */
  hidden: number;
  /** Сколько раз модель была вызвана: для лимита сессии */
  attempts: number;
}

export async function parsePhrase(input: ParseInput, catalog: Solution[], deps: ModelDeps = {}): Promise<ParseResult> {
  const masked = maskPersonal(clip(input.phrase, INPUT_LIMITS.phrase));
  const answer = await generateJson({
    node: 'phrase_parse',
    version: PROMPT_VERSION.phrase_parse,
    system: phraseSystemPrompt(catalog, input.industry, input.role),
    user: masked.text,
    schema: PhraseParseSchema,
    fallback: () => mockParse(masked.text, catalog, input.industry?.id ?? null),
    maxTokens: 500,
    ...deps,
  });
  const facts = factsFromPhrase(masked.text, answer.data, catalog);
  return { understood: facts != null, facts, provider: answer.provider, ms: answer.ms, hidden: masked.hidden, attempts: answer.attempts };
}

// ---------- узел 2: тексты ТЗ ----------

/** Шаблон текстов ТЗ: работает без модели и подменяет ответ модели с выдуманным числом. Рублей в нём нет */
export const templateTaskText = (facts: DiagnosticFacts, solution: Solution): TaskText => plainTaskText(facts, solution);

/** Все числа из текста: слитные и с пробелами между разрядами */
export function numbersIn(text: string): number[] {
  const matches = text.match(/\d+(?:[\s  ]\d{3})*(?:[.,]\d+)?/g) ?? [];
  return matches.map((item) => Number(item.replace(/[\s  ]/g, '').replace(',', '.')));
}

/** Причина отказа, если в тексте модели есть число, которого не было на входе */
export function inventedNumbers(text: string, allowed: Set<number>): string | null {
  const extra = numbersIn(text).filter((value) => !allowed.has(value));
  return extra.length > 0 ? `в тексте есть числа, которых не было на входе: ${extra.join(', ')}. Убери их` : null;
}

export interface TaskTextResult {
  text: TaskText;
  provider: string;
  /** Сколько раз модель была вызвана: для лимита сессии */
  attempts: number;
}

/**
 * Тексты ТЗ от модели. Модель получает готовые числа и новых добавлять не вправе:
 * если в ответе есть число, которого не было на входе, весь текст заменяется шаблоном.
 */
export async function writeTaskText(
  facts: DiagnosticFacts,
  solution: Solution,
  view: Pick<CardView, 'potential'>,
  role: Role,
  deps: ModelDeps = {},
): Promise<TaskTextResult> {
  const template = templateTaskText(facts, solution);
  const given = {
    process: facts.process,
    pain: facts.pain,
    solution: solution.title,
    result: solution.result,
    systems: facts.systems.join(', '),
    hours_per_week: facts.hours_per_week,
    loss_month_rub: view.potential.loss_month_rub,
    budget_rub: facts.budget_rub,
    deadline_weeks: facts.deadline_weeks,
    kpi_metric: solution.kpi.metric,
    kpi_unit: solution.kpi.unit,
    kpi_baseline: facts.kpi_baseline,
    kpi_change_pct: solution.kpi.target_change_pct,
    kpi_target:
      facts.kpi_baseline == null ? null : kpiTarget(facts.kpi_baseline, solution.kpi.direction, solution.kpi.target_change_pct),
  };
  // Разрешены числа из входа: числовые поля и цифры внутри строк. Цифра в названии системы (1С) берётся из списка систем
  const allowed = new Set<number>();
  for (const value of Object.values(given)) {
    if (typeof value === 'number') allowed.add(value);
    else if (typeof value === 'string') for (const item of numbersIn(value)) allowed.add(item);
  }
  const answer = await generateJson({
    node: 'task_text',
    version: PROMPT_VERSION.task_text,
    system: [
      'Ты пишешь тексты технического задания на одну страницу. Его прочтут двое: руководитель компании и ИТ-исполнитель. Отвечаешь только JSON по схеме.',
      `Заказчик: ${ROLE_LABELS[role].toLowerCase()}. Язык простой и точный: исполнитель должен понять задачу без созвона. Без слов ИИ, нейросеть, агент.`,
      'Используй только факты и числа из входных данных. Новых чисел не добавляй, имеющиеся не пересчитывай.',
      'Если числа нет во входных данных (null), не упоминай его.',
    ].join('\n'),
    user: JSON.stringify(given),
    schema: TaskTextSchema,
    fallback: () => template,
    maxTokens: 400,
    check: (data) => inventedNumbers(`${data.title} ${data.summary} ${data.kpi_wording}`, allowed),
    ...deps,
  });
  return { text: answer.data, provider: answer.provider, attempts: answer.attempts };
}
