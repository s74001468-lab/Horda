import type { Industry, Solution } from '../contracts';
import { V12_LIMITS, type ParseResponse, type V12Provider } from '../contracts/v12';
import { systemStem } from '../core/diagnostic';
import { maskPersonal } from '../core/mask';
import { mockParse, parsePhrase, type ModelDeps } from './diagnostic';

/**
 * Разбор свободного текста для /api/v12/parse поверх узла разбора фразы.
 * Модель зовётся только внутри parsePhrase (generateJson), отказ модели даёт разбор по словарю.
 * Задачи: сначала то, что выбрала модель, дальше добор из словаря каталога. Не больше четырёх id.
 */

const normalize = (text: string) => text.toLowerCase().replace(/ё/g, 'е');
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasKeyword = (text: string, word: string) => new RegExp(`(?<![а-яa-z0-9])${escapeRe(normalize(word))}`, 'i').test(text);

/** Типы задач по словарю: число совпавших ключевых слов, при равенстве порядок каталога */
export function dictionaryTasks(text: string, catalog: Solution[]): string[] {
  const source = normalize(text);
  return catalog
    .map((solution, index) => ({ id: solution.id, index, score: solution.keywords.filter((word) => hasKeyword(source, word)).length }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.id);
}

/** Системы из каталога, названные в тексте, в порядке упоминания */
export function systemsIn(text: string, catalog: Solution[]): string[] {
  const source = normalize(text).replace(/1c/g, '1с');
  const all = Array.from(new Set(catalog.flatMap((solution) => solution.systems)));
  return all
    .map((system) => {
      const match = new RegExp(`(?<![а-яa-z0-9])${escapeRe(systemStem(system))}`, 'i').exec(source);
      return { system, at: match ? match.index : -1 };
    })
    .filter((item) => item.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((item) => item.system);
}

/** Город и то, как его искать: первое слово названия без окончания */
const CITIES: [string, string][] = [
  ['Краснодар', 'Краснодар'], ['Сочи', 'Соч'], ['Новороссийск', 'Новороссийск'], ['Армавир', 'Армавир'], ['Анапа', 'Анап'],
  ['Геленджик', 'Геленджик'], ['Ейск', 'Ейск'], ['Туапсе', 'Туапсе'], ['Кропоткин', 'Кропоткин'], ['Славянск-на-Кубани', 'Славянск'],
  ['Тимашевск', 'Тимашевск'], ['Белореченск', 'Белореченск'], ['Усть-Лабинск', 'Усть-Лабинск'], ['Лабинск', 'Лабинск'],
  ['Крымск', 'Крымск'], ['Горячий Ключ', 'Горяч[а-яё]*\\s+Ключ'], ['Темрюк', 'Темрюк'], ['Тихорецк', 'Тихорецк'], ['Майкоп', 'Майкоп'],
  ['Ростов-на-Дону', 'Ростов'], ['Ставрополь', 'Ставропол'], ['Москва', 'Москв'], ['Санкт-Петербург', 'Санкт-Петербург'],
];
// С заглавной буквы и с начала слова: в Краснодаре, из Анапы. Сочинение городом Сочи не станет
const CITY_RES = CITIES.map(([city, stem]) => ({ city, re: new RegExp(`(?<![А-Яа-яЁё-])${stem}[а-яё]{0,3}(?![А-Яа-яЁё])`) }));

export function cityIn(text: string): string | null {
  let best: { city: string; at: number } | null = null;
  for (const { city, re } of CITY_RES) {
    const match = re.exec(text);
    if (match && (best == null || match.index < best.at)) best = { city, at: match.index };
  }
  return best?.city ?? null;
}

const INDUSTRY_WORDS: Record<string, string[]> = {
  agro: ['урожа', 'поле', 'полей', 'агро', 'зерн', 'посев', 'теплиц', 'ферм', 'хозяйств', 'виноград'],
  manufacturing: ['завод', 'производств', 'цех', 'станк', 'конвейер'],
  trade: ['магазин', 'розниц', 'опт', 'маркетплейс', 'торгов'],
  hospitality: ['гостиниц', 'отел', 'ресторан', 'кафе', 'гост', 'номер', 'санатор', 'турист'],
  food: ['пищев', 'молок', 'мясо', 'хлеб', 'консерв', 'кондитер'],
  logistics: ['склад', 'логист', 'перевоз', 'доставк', 'грузоперевоз'],
  construction: ['стройк', 'строител', 'застройщ', 'ремонт квартир'],
  medicine: ['клиник', 'пациент', 'врач', 'медицин', 'стоматолог'],
  services: ['салон', 'услуг', 'сервис'],
};

/** Отрасль: выбранная на сайте, иначе по словам текста, иначе по единственной отрасли главной задачи */
export function industryFor(text: string, given: string | null, tasks: string[], industries: Industry[], catalog: Solution[]): string | null {
  if (given && industries.some((item) => item.id === given)) return given;
  const source = normalize(text);
  const scored = Object.entries(INDUSTRY_WORDS)
    .map(([id, words]) => ({ id, score: words.filter((word) => hasKeyword(source, word)).length }))
    .filter((item) => item.score > 0 && industries.some((industry) => industry.id === item.id))
    .sort((a, b) => b.score - a.score);
  if (scored[0]) return scored[0].id;
  const main = catalog.find((solution) => solution.id === tasks[0]);
  return main && main.industries.length === 1 ? main.industries[0] : null;
}

// Кэш слоя модели не помнит, кто ответил. Помним сами: повтор фразы честно подписан той же моделью
const answeredBy = new Map<string, V12Provider>();
const rememberProvider = (key: string, provider: V12Provider) => {
  answeredBy.set(key, provider);
  if (answeredBy.size > 1000) answeredBy.delete(answeredBy.keys().next().value as string);
};

function providerName(raw: string, key: string): V12Provider {
  if (raw === 'deepseek' || raw === 'gigachat' || raw === 'yandex') {
    rememberProvider(key, raw);
    return raw;
  }
  if (raw === 'cache') return answeredBy.get(key) ?? 'rules';
  return 'rules';
}

export interface ParseInput {
  text: string;
  industry: string | null;
}

export async function parseText(
  input: ParseInput,
  catalog: Solution[],
  industries: Industry[],
  deps: ModelDeps = {},
): Promise<ParseResponse & { attempts: number }> {
  const started = Date.now();
  const masked = maskPersonal(input.text.trim().slice(0, V12_LIMITS.text)).text;
  const industry = industries.find((item) => item.id === input.industry) ?? null;
  const result = await parsePhrase({ phrase: masked, role: 'operations', industry }, catalog, deps);
  const facts = result.facts;

  const tasks = Array.from(new Set([...(facts?.solution_ids ?? []), ...dictionaryTasks(masked, catalog)])).slice(0, V12_LIMITS.maxTasks);
  const systems = Array.from(new Set([...(facts?.systems ?? []), ...systemsIn(masked, catalog)]));

  // Потери только с числом из текста: факты принимают число лишь с цитатой из ввода
  let loss = facts?.error_cost_month_rub ?? null;
  if (loss == null) {
    const rules = mockParse(masked, catalog, industry?.id ?? null);
    loss = rules.error_cost_known ? rules.error_cost_month_rub : null;
  }

  return {
    tasks,
    systems,
    city: cityIn(masked),
    industry: industryFor(masked, input.industry, tasks, industries, catalog),
    loss,
    provider: providerName(result.provider, normalize(masked).replace(/\s+/g, ' ')),
    ms: Date.now() - started,
    attempts: result.attempts,
  };
}
