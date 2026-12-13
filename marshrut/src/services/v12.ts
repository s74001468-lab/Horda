import { z } from 'zod';
import type { Industry, Solution } from '../contracts';
import { CARD_LIMITS, V12_LIMITS, type ParseResponse, type TaskCard, type V12Provider } from '../contracts/v12';
import { systemStem } from '../core/diagnostic';
import { maskPersonal } from '../core/mask';
import { generateJson } from '../llm';
import { inventedNumbers, mockParse, numbersIn, type ModelDeps } from './diagnostic';
import { allowedNumbers, forbiddenIn, plainText } from './v12-brief';
import { parseSystemPrompt } from './v12-prompts';

/**
 * Разбор свободного текста для /api/v12/parse: узел task_parse.
 * Модель называет, чем занимается компания, выбирает отрасль и от одной до трёх задач словами заказчика.
 * Тип работ у каждой задачи из каталога: по нему сайт подбирает команды. Отказ модели даёт разбор по словарю без карточек.
 * Задачи в ответе: сначала карточки модели, дальше добор из словаря каталога. Не больше четырёх id.
 */

export const PROMPT_VERSION_PARSE = 'v3';

/**
 * Способ, которым тип работ решает задачу. Модель выбирает тип по способу, а не по совпадению слов:
 * хозяйству, которое не видит, какое животное набрало вес, ближе контроль по камере, чем прогноз спроса.
 */
const METHOD: Record<string, string> = {
  'requests-assistant': 'Ответы клиентам на обращения из мессенджеров, с сайта и по телефону, запись и передача готовой заявки человеку',
  'orders-to-1c': 'Перенос заказов, заявок и правок из сообщений, почты и файлов в учётную программу или общий список без ручного набора',
  'docs-recognition': 'Распознавание бумажных и сканированных документов и сверка с учётом',
  receivables: 'Контроль оплат: напоминания должникам и прогноз поступлений',
  'call-analytics': 'Расшифровка и разбор телефонных разговоров с клиентами',
  'knowledge-assistant': 'Ответы сотрудникам по регламентам, инструкциям и внутренним документам',
  'product-cards': 'Подготовка описаний и карточек товаров',
  'demand-forecast': 'Расчёт и прогноз по накопленным данным: сколько продадут, сколько закупить или произвести, сколько будет стоить',
  'quality-vision': 'Камера смотрит на продукцию, сырьё, животных или объект и находит отклонения: брак, размер, вес, состояние',
  'equipment-monitoring': 'Датчики и данные с оборудования и техники: предупреждение о поломках и отклонениях в работе',
  'field-monitoring': 'Съёмка полей и угодий с воздуха, карта проблемных участков',
};

/**
 * Типовой случай каждого типа: с какой бедой приходят в каталог за этим типом работ.
 * По нему модель решает, точный это тип или только ближайший. Для ближайшего сайт не показывает типовую цену и окупаемость.
 */
const TYPICAL: Record<string, string> = {
  'requests-assistant': 'клиенты пишут и звонят, компания не успевает отвечать и записывать',
  'orders-to-1c': 'заказы приходят сообщениями и письмами, их вручную набирают в учётную программу',
  'docs-recognition': 'накладные, акты и счета вручную вводят и сверяют с учётом',
  receivables: 'клиенты платят с опозданием, за долгами следят вручную',
  'call-analytics': 'разговоры менеджеров с клиентами никто не слушает и не разбирает',
  'knowledge-assistant': 'сотрудники долго ищут ответы в регламентах, инструкциях и архиве документов',
  'product-cards': 'описания товаров для магазина или маркетплейса пишут вручную',
  'demand-forecast': 'закупки или выпуск планируют на глаз, товара то не хватает, то он залёживается',
  'quality-vision': 'брак готовой продукции на производстве ищут глазами',
  'equipment-monitoring': 'станки или техника ломаются внезапно, простой дорого стоит',
  'field-monitoring': 'поля осматривают редко, проблемные участки находят поздно',
};

/** Ответ модели. Пределы с запасом: длинная строка не должна отклонять весь ответ, точные пределы держит отбор ниже */
export const TaskParseSchema = z.object({
  understood: z.boolean(),
  niche: z.string().max(200).default(''),
  industry: z.string().max(60).default(''),
  cards: z
    .array(z.object({ id: z.string().max(80), label: z.string().max(240), sub: z.string().max(400).default(''), exact: z.boolean().optional() }))
    .max(6)
    .default([]),
  systems: z.array(z.string().max(80)).max(12).default([]),
  // Быстрые модели иногда возвращают сумму строкой: принимаем и число, и строку
  loss_month_rub: z.union([z.number(), z.string()]).default(0),
  loss_quote: z.string().max(300).default(''),
});
export type TaskParse = z.infer<typeof TaskParseSchema>;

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

const FALSE_FRIENDS = new Set(['почти', 'почтение', 'почтенный']);

/** Системы из каталога, названные в тексте, в порядке упоминания */
export function systemsIn(text: string, catalog: Solution[]): string[] {
  const source = normalize(text).replace(/1c/g, '1с');
  const all = Array.from(new Set(catalog.flatMap((solution) => solution.systems)));
  return all
    .map((system) => {
      // Слова-обманки: почти начинается как почта, но программой не является
      const re = new RegExp(`(?<![а-яa-z0-9])${escapeRe(systemStem(system))}[а-яa-z0-9]*`, 'gi');
      let match: RegExpExecArray | null;
      while ((match = re.exec(source))) if (!FALSE_FRIENDS.has(match[0])) break;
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

const flat = (text: string) => normalize(text).replace(/\s+/g, ' ').trim();
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const noEndDot = (text: string) => text.replace(/[.;,:\s]+$/, '');

/** Основы значимых слов: от пяти букв, первые пять */
const stemsOf = (text: string) => new Set((normalize(text).match(/[а-яa-z]{5,}/g) ?? []).map((word) => word.slice(0, 5)));
/** Сколько значимых слов у двух подписей общие */
export const sharedStems = (a: string, b: string) => {
  const other = stemsOf(b);
  return [...stemsOf(a)].filter((stem) => other.has(stem)).length;
};

/**
 * Две подписи об одном и том же: общих значимых слов три и больше или не меньше двух третей более короткой подписи.
 * Соседние задачи одного дела делят предмет (пациенты, заказы), поэтому одного-двух общих слов в длинной подписи мало.
 */
export function sameCard(a: string, b: string): boolean {
  const shared = sharedStems(a, b);
  const least = Math.min(stemsOf(a).size, stemsOf(b).size);
  return shared >= 3 || (shared >= 2 && shared * 3 >= least * 2);
}

/** Строка не длиннее предела: лишние части после запятой отбрасываются с конца. Не уложилась и одна часть: пусто */
export function fitClauses(text: string, max: number): string {
  let out = text;
  while (out.length > max) {
    const cut = out.lastIndexOf(', ');
    if (cut < 0) return '';
    out = out.slice(0, cut);
  }
  return out;
}

/** Что не так с подписью карточки: число не из описания, цена, срок, проценты, обещание. null, если всё в порядке */
const badCardText = (text: string, allowed: Set<number>, said: string) =>
  inventedNumbers(text, allowed) ?? forbiddenIn(text, false, [], said, true);

/**
 * Карточки модели после проверки: тип из каталога, без повторов, подпись без чисел и обещаний.
 * Плохая подпись выбрасывает карточку, плохая вторая строка только саму строку.
 */
export function cleanCards(cards: TaskParse['cards'], catalog: Solution[], text: string): { cards: TaskCard[]; why: string | null } {
  const allowed = allowedNumbers(text);
  // Точный тип подтверждают двое: модель и словарь каталога по словам заказчика. Иначе тип ближайший, и типовую цену сайт не покажет
  const named = new Set(dictionaryTasks(text, catalog));
  const out: TaskCard[] = [];
  let why: string | null = null;
  for (const card of cards) {
    if (out.length >= CARD_LIMITS.cards) break;
    if (!catalog.some((solution) => solution.id === card.id)) {
      why ??= `id ${card.id} нет в каталоге`;
      continue;
    }
    if (out.some((item) => item.id === card.id)) continue;
    const label = upperFirst(noEndDot(plainText(card.label)));
    // Вторая карточка о том же самом, что и уже принятая, человеку ничего не добавляет
    if (out.some((item) => sameCard(item.label, label))) continue;
    const bad = label.length < 6 || label.length > CARD_LIMITS.label ? 'подпись карточки должна быть от 6 до 46 знаков' : badCardText(label, allowed, text);
    if (bad) {
      why ??= `карточка ${card.id}: ${bad}`;
      continue;
    }
    const sub = fitClauses(noEndDot(plainText(card.sub ?? '')), CARD_LIMITS.sub);
    out.push({ id: card.id, label, sub: sub && !badCardText(sub, allowed, text) ? sub : '', near: card.exact === false || !named.has(card.id) });
  }
  return { cards: out, why };
}

/** Потери от модели принимаются только с дословной цитатой из описания, в которой стоит эта сумма */
export function quotedLoss(raw: number | string, quote: string, text: string): number | null {
  const value = typeof raw === 'number' ? raw : Number(String(raw).replace(/[\s ]/g, '').replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0 || value > 1e10) return null;
  const piece = flat(quote);
  if (piece.length < 3 || !flat(text).includes(piece)) return null;
  return numbersIn(quote).some((n) => n === value || n * 1000 === value || n * 1e6 === value) ? Math.round(value) : null;
}

/** Чем занимается компания: короткая строка без чисел, со строчной буквы */
function cleanNiche(raw: string): string | null {
  const text = noEndDot(plainText(raw));
  if (text.length < 3 || text.length > CARD_LIMITS.niche || /\d/.test(text) || forbiddenIn(text)) return null;
  // Сокращения вроде ИП и ООО остаются как есть
  return /^[А-ЯЁA-Z][а-яёa-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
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
  const given = industries.find((item) => item.id === input.industry) ?? null;
  const rules = mockParse(masked, catalog, given?.id ?? null);
  // Названия каталога модели не показываем: из них в подпись карточки утекали чужие слова вроде на линии
  const lines = catalog.map((solution) => ({
    id: solution.id,
    method: METHOD[solution.id] ?? `${solution.title}. ${solution.result}`,
    typical: TYPICAL[solution.id] ?? solution.pain,
  }));

  const answer = await generateJson({
    node: 'task_parse',
    version: PROMPT_VERSION_PARSE,
    system: parseSystemPrompt(lines, industries, given?.id ?? null),
    user: masked,
    schema: TaskParseSchema,
    fallback: (): TaskParse => ({ understood: false, niche: '', industry: '', cards: [], systems: [], loss_month_rub: 0, loss_quote: '' }),
    maxTokens: 700,
    // Модель поняла задачу, но ни одна карточка не годится: одна попытка исправиться
    check: (data) => {
      if (!data.understood) return null;
      const { cards, why } = cleanCards(data.cards, catalog, masked);
      return cards.length ? null : (why ?? 'нужна хотя бы одна карточка задачи');
    },
    ...deps,
  });
  const provider = providerName(answer.provider, normalize(masked).replace(/\s+/g, ' '));
  const byModel = provider !== 'rules' && answer.data.understood;
  const cards = byModel ? cleanCards(answer.data.cards, catalog, masked).cards : [];

  // Модель прочитала описание и рабочей задачи в нём не нашла (кредит, вопрос о площадке, просьба не по делу):
  // по одному слову вроде станок или инструкции задачу не подбираем, сайт честно говорит, что задачи нет
  // и показывает общий список без отметок. Без модели разбор идёт по словарю, как раньше
  const off = provider !== 'rules' && !answer.data.understood;
  const tasks = off ? [] : Array.from(new Set([...cards.map((card) => card.id), ...dictionaryTasks(masked, catalog)])).slice(0, V12_LIMITS.maxTasks);
  // Системы от модели принимаются, только если названы в описании
  const source = flat(masked).replace(/1c/g, '1с');
  const known = Array.from(new Set(catalog.flatMap((solution) => solution.systems)));
  const named = byModel
    ? answer.data.systems
        .map((item) => known.find((system) => flat(system) === flat(item).replace(/1c/g, '1с')))
        .filter((system): system is string => system != null && source.includes(systemStem(system)))
    : [];
  const systems = Array.from(new Set([...named, ...systemsIn(masked, catalog)]));

  // Потери только с числом из текста: сначала правило, затем число модели с дословной цитатой
  const loss = rules.error_cost_known
    ? rules.error_cost_month_rub
    : byModel
      ? quotedLoss(answer.data.loss_month_rub, answer.data.loss_quote, masked)
      : null;

  // Отрасль: выбранная на сайте, затем названная моделью, затем по словам и по главной задаче
  const modelIndustry = byModel ? (industries.find((item) => item.id === answer.data.industry.trim())?.id ?? null) : null;

  return {
    tasks,
    systems,
    city: cityIn(masked),
    industry: given?.id ?? modelIndustry ?? industryFor(masked, null, tasks, industries, catalog),
    loss,
    cards,
    niche: byModel ? cleanNiche(answer.data.niche) : null,
    off,
    provider,
    ms: Date.now() - started,
    attempts: answer.attempts,
  };
}
