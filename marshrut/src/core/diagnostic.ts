import type { CardField, DiagnosticFacts, EditableField, PhraseParse, Question, Solution } from '../contracts';
import { DEFAULT_HOURLY_COST_RUB, lossPerMonth } from './potential';

/**
 * Уточнение задачи без модели в цикле. Диалог ведёт код по таблице из шести вопросов с быстрыми ответами.
 * Модель один раз разбирает свободную фразу, и вопросы, на которые фраза уже ответила, пропускаются:
 * заказчик с готовой задачей отвечает на один-два вопроса, заказчик с жалобой на все шесть.
 * Повторный ввод той же фразы и тех же ответов даёт то же ТЗ.
 * Функции чистые и работают в браузере: на ответ кнопкой запрос к серверу не нужен.
 */

export const MAX_QUESTIONS = 6;

export function emptyFacts(process: string, pain: string, solutionIds: string[]): DiagnosticFacts {
  return {
    process,
    source_phrase: '',
    pain,
    hours_per_week: null,
    people: null,
    hourly_cost_rub: null,
    error_cost_month_rub: null,
    systems: [],
    kpi_baseline: null,
    budget_rub: null,
    deadline_weeks: null,
    solution_ids: solutionIds,
    sources: {},
  };
}

/** Показатель типа задачи сам измеряется в часах людей в неделю: тогда вопрос о часах и вопрос о показателе это один вопрос */
export const kpiIsWeeklyHours = (solution: Solution): boolean =>
  solution.kpi.unit === 'ч' && /в неделю/i.test(solution.kpi.metric);

/** Таблица вопросов для типа решения. От каталога зависят два: системы и текущее значение показателя */
export function questionsFor(solution: Solution): Question[] {
  const sameAsHours = kpiIsWeeklyHours(solution);
  const all: Question[] = [
    {
      id: 'hours',
      text: 'Сколько часов в неделю люди тратят на эту работу?',
      hint: 'Считайте всех, кто занят процессом. Точность до часа не нужна.',
      fields: ['hours_per_week'],
      kind: 'single',
      options: [
        { label: 'До 10 часов', set: { hours_per_week: 6 } },
        { label: '10-20 часов', set: { hours_per_week: 15 } },
        { label: '20-40 часов', set: { hours_per_week: 30 } },
        { label: 'Больше 40 часов', set: { hours_per_week: 50 } },
        { label: 'Не знаю', set: { hours_per_week: null } },
      ],
    },
    {
      id: 'losses',
      text: 'Сколько денег в месяц компания теряет на этой проблеме?',
      hint: 'Брак, простои, упущенные заказы, штрафы, возвраты. Это прямые деньги, они считаются отдельно от времени.',
      fields: ['error_cost_month_rub'],
      kind: 'single',
      options: [
        { label: 'До 50 тысяч ₽', set: { error_cost_month_rub: 30_000 } },
        { label: '50-200 тысяч ₽', set: { error_cost_month_rub: 100_000 } },
        { label: '200-500 тысяч ₽', set: { error_cost_month_rub: 350_000 } },
        { label: 'Больше 500 тысяч ₽', set: { error_cost_month_rub: 700_000 } },
        { label: 'Не считали', set: { error_cost_month_rub: null } },
      ],
    },
    {
      id: 'systems',
      text: 'В каких системах лежат данные по этой задаче?',
      hint: 'Отметьте все, что подходит. Исполнителю это нужно, чтобы оценить объём работы.',
      fields: ['systems'],
      kind: 'multi',
      options: [...solution.systems.slice(0, 6), 'Бумага или ничего из списка'].map((label) => ({
        label,
        set: { systems: label === 'Бумага или ничего из списка' ? [] : [label] },
      })),
    },
    {
      id: 'baseline',
      text: solution.kpi.baseline_question,
      hint: `По этой цифре вы с исполнителем поймёте, получилось ли. Показатель: ${solution.kpi.metric.toLowerCase()}.`,
      // Показатель в часах в неделю закрывает и масштаб: второй раз о часах не спрашиваем
      fields: sameAsHours ? ['kpi_baseline', 'hours_per_week'] : ['kpi_baseline'],
      kind: 'single',
      options: solution.kpi.baseline_options.map((option) => ({
        label: option.label,
        set: sameAsHours ? { kpi_baseline: option.value, hours_per_week: option.value } : { kpi_baseline: option.value },
      })),
    },
    {
      id: 'budget',
      text: 'Какой бюджет вы готовы выделить на задачу?',
      hint: 'Цену назовёт исполнитель. По бюджету он сразу скажет, какой объём в него помещается.',
      fields: ['budget_rub'],
      kind: 'single',
      options: [
        { label: 'До 300 тысяч ₽', set: { budget_rub: 300_000 } },
        { label: 'До 1 млн ₽', set: { budget_rub: 1_000_000 } },
        { label: 'До 3 млн ₽', set: { budget_rub: 3_000_000 } },
        { label: 'Больше 3 млн ₽', set: { budget_rub: 5_000_000 } },
        { label: 'Пока не знаю', set: { budget_rub: null } },
      ],
    },
    {
      id: 'deadline',
      text: 'Когда нужен результат?',
      hint: 'Срок увидит исполнитель: по нему он решает, браться ли за задачу и как делить её на этапы.',
      fields: ['deadline_weeks'],
      kind: 'single',
      options: [
        { label: 'За месяц', set: { deadline_weeks: 4 } },
        { label: 'За квартал', set: { deadline_weeks: 13 } },
        { label: 'За полгода', set: { deadline_weeks: 26 } },
        { label: 'Не горит', set: { deadline_weeks: 52 } },
        { label: 'Пока не знаю', set: { deadline_weeks: null } },
      ],
    },
  ];
  return sameAsHours ? all.filter((question) => question.id !== 'hours') : all;
}

const isAnswered = (facts: DiagnosticFacts, question: Question): boolean =>
  question.fields.every((field) => facts.sources[field] != null);

/** Следующий вопрос или null, если спрашивать больше нечего */
export function nextQuestion(facts: DiagnosticFacts, solution: Solution): Question | null {
  return questionsFor(solution).find((question) => !isAnswered(facts, question)) ?? null;
}

/** Сколько вопросов закрыто и сколько всего: для полосы прогресса и для фразы ИИ сократил опрос */
export function progress(facts: DiagnosticFacts, solution: Solution): { answered: number; total: number } {
  const questions = questionsFor(solution);
  return { answered: questions.filter((question) => isAnswered(facts, question)).length, total: questions.length };
}

const UNKNOWN_NOTE: Record<CardField, string> = {
  hours_per_week: 'Заказчик не знает часов: стоимость времени в расчёт не вошла',
  people: 'Число людей не названо',
  hourly_cost_rub: `Стоимость часа не названа: взято ${DEFAULT_HOURLY_COST_RUB} ₽, допущение площадки`,
  error_cost_month_rub: 'Прямые потери не считали: в расчёт не вошли',
  systems: 'Системы не названы',
  kpi_baseline: 'Текущее значение показателя не замеряли: впишите его в ТЗ, когда замерите',
  budget_rub: 'Бюджет не назван: исполнители ответят без оглядки на него',
  deadline_weeks: 'Срок не назван',
};

/** Применяет ответ на вопрос. Возвращает новые факты, исходные не меняет */
export function applyAnswer(facts: DiagnosticFacts, question: Question, labels: string[]): DiagnosticFacts {
  const chosen = question.options.filter((option) => labels.includes(option.label));
  if (chosen.length === 0) throw new Error(`У вопроса ${question.id} нет варианта: ${labels.join(', ')}`);
  const picked = question.kind === 'multi' ? chosen : chosen.slice(0, 1);

  const next: DiagnosticFacts = { ...facts, systems: [...facts.systems], sources: { ...facts.sources } };
  for (const option of picked) {
    const { systems, ...rest } = option.set;
    Object.assign(next, rest);
    if (systems) next.systems = Array.from(new Set([...next.systems, ...systems]));
  }

  const evidence = picked.map((option) => option.label).join(', ');
  for (const field of question.fields) {
    const value = next[field];
    const unknown = value == null || (Array.isArray(value) && value.length === 0);
    next.sources[field] = unknown
      ? { source: 'assumption', evidence: UNKNOWN_NOTE[field] }
      : { source: 'answer', evidence };
  }
  return next;
}

/** Правка числа заказчиком или сотрудником, которому переслали ТЗ */
export function editFact(facts: DiagnosticFacts, field: EditableField, value: number, who: string): DiagnosticFacts {
  return {
    ...facts,
    [field]: value,
    sources: { ...facts.sources, [field]: { source: 'edited', evidence: `Поправил ${who}` } },
  };
}

const normalize = (text: string) => text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/** Основа названия системы для поиска во фразе: почта находит почты, сайт находит сайте */
export function systemStem(system: string): string {
  const lower = normalize(system);
  return /[а-я]$/.test(lower) && lower.length >= 5 ? lower.slice(0, -1) : lower;
}

/**
 * Факты из разбора фразы. Число принимается, только если модель привела цитату, и эта цитата есть во фразе.
 * Так модель не может выдумать часы, потери или бюджет: без цитаты поле остаётся пустым, и о нём спросит вопрос.
 * Возвращает null, если фраза не понята или тип решения не из каталога.
 */
export function factsFromPhrase(phrase: string, parse: PhraseParse, catalog: Solution[]): DiagnosticFacts | null {
  if (!parse.understood) return null;
  const ids = Array.from(new Set([parse.solution_main, parse.solution_alt])).filter((id) =>
    catalog.some((solution) => solution.id === id),
  );
  const main = catalog.find((solution) => solution.id === parse.solution_main);
  if (!main || ids.length === 0) return null;

  const source = normalize(phrase);
  const quoted = (quote: string) => quote.trim().length > 0 && source.includes(normalize(quote));
  const facts = emptyFacts(parse.process.trim(), parse.pain.trim(), ids);
  facts.source_phrase = phrase.trim().slice(0, 4000);

  const take = (
    field: 'hours_per_week' | 'people' | 'error_cost_month_rub' | 'kpi_baseline' | 'budget_rub' | 'deadline_weeks',
    known: boolean,
    value: number,
    quote: string,
  ) => {
    if (!known || !(value > 0) || !quoted(quote)) return;
    facts[field] = field === 'people' ? Math.round(value) : value;
    facts.sources[field] = { source: 'phrase', evidence: quote.trim() };
  };
  take('hours_per_week', parse.hours_known, parse.hours_per_week, parse.hours_quote);
  take('people', parse.people_known, parse.people, parse.people_quote);
  take('error_cost_month_rub', parse.error_cost_known, parse.error_cost_month_rub, parse.error_quote);
  take('kpi_baseline', parse.baseline_known, parse.kpi_baseline, parse.baseline_quote);
  take('budget_rub', parse.budget_known, parse.budget_rub, parse.budget_quote);
  take('deadline_weeks', parse.deadline_known, parse.deadline_weeks, parse.deadline_quote);
  // Показатель в часах в неделю и часы работы это одно число: названное один раз закрывает оба поля
  if (kpiIsWeeklyHours(main)) {
    if (facts.kpi_baseline == null && facts.hours_per_week != null) {
      facts.kpi_baseline = facts.hours_per_week;
      facts.sources.kpi_baseline = facts.sources.hours_per_week;
    } else if (facts.hours_per_week == null && facts.kpi_baseline != null) {
      facts.hours_per_week = facts.kpi_baseline;
      facts.sources.hours_per_week = facts.sources.kpi_baseline;
    }
  }

  const named = parse.systems
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const systems = main.systems.filter(
    (system) => named.some((item) => normalize(item) === normalize(system)) && source.includes(systemStem(system)),
  );
  if (systems.length > 0) {
    facts.systems = systems;
    facts.sources.systems = { source: 'phrase', evidence: systems.join(', ') };
  }
  return facts;
}

/** Цена проблемы по тому, что уже известно. Показывается после каждого ответа: цифра появляется рано и уточняется */
export const runningLoss = (facts: DiagnosticFacts): number | null => {
  const loss = lossPerMonth(facts);
  return loss == null ? null : Math.round(loss / 1000) * 1000;
};
