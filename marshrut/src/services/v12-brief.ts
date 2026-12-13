import { z } from 'zod';
import { BRIEF_LIST_LIMITS, SPEC_LIMIT, type BriefInput, type BriefResponse, type BriefSpec, type MatchBody, type MatchResponse, type V12Provider } from '../contracts/v12';
import { maskPersonal } from '../core/mask';
import { generateJson } from '../llm';
import { inventedNumbers, numbersIn, type ModelDeps } from './diagnostic';
import { BRIEF_SYSTEM, MATCH_SYSTEM } from './v12-prompts';

/**
 * Два узла модели для сайта версии 12: суть брифа (/api/v12/brief) и пояснения к командам (/api/v12/match).
 * Модель пишет только слова. Числа, которых не было на входе, цена, срок, проценты и обещания результата отклоняет check.
 * Без модели, при отказе или непрошедшей проверке ответ пустой: сайт оставляет свой текст.
 */

export const PROMPT_VERSION_V12 = { brief_summary: 'v6', team_reasons: 'v7', niche_questions: 'v1' } as const;

// ---------- общее ----------

const mask = (text: string | null | undefined) => (text ? maskPersonal(text).text : text ?? null);

/** Бриф с закрытыми личными данными: все свободные строки проходят maskPersonal до модели */
export function maskedBrief(input: BriefInput) {
  return {
    text: mask(input.text) ?? '',
    industry: mask(input.industry),
    task: mask(input.task) ?? '',
    also: input.also.map((item) => mask(item) ?? ''),
    answers: input.answers.map((item) => ({ q: mask(item.q) ?? '', a: mask(item.a) ?? '' })),
    budget: mask(input.budget),
    start: mask(input.start),
    company: {
      name: mask(input.company.name),
      size: mask(input.company.size),
      role: mask(input.company.role),
      position: mask(input.company.position),
      about: mask(input.company.about),
    },
    loss: input.loss,
  };
}
type MaskedBrief = ReturnType<typeof maskedBrief>;

/** Числа, которые модель вправе повторить: всё, что есть во входе, и потери в тысячах и миллионах */
export function allowedNumbers(value: unknown, into = new Set<number>()): Set<number> {
  if (typeof value === 'number') {
    into.add(value);
    if (value >= 1000) into.add(value / 1000);
    if (value >= 1e6) into.add(value / 1e6);
  } else if (typeof value === 'string') for (const item of numbersIn(value)) into.add(item);
  else if (Array.isArray(value)) for (const item of value) allowedNumbers(item, into);
  else if (value && typeof value === 'object') for (const item of Object.values(value)) allowedNumbers(item, into);
  return into;
}

const NUM_WORD = '(?:одн[а-яё]+|дв[ае]|двух|три|тр[её]х|четыре|четыр[её]х|пять|пяти|шесть|шести|семь|восемь|девять|десять|десяти|полтор[а-яё]+)';
const SPAN_SHORT = '(?:дн(?:я|ей|ями)?|день|недел[а-яё]*|месяц[а-яё]*)';
const SPAN_LONG = '(?:недел[а-яё]*|месяц[а-яё]*|полгода|квартал[а-яё]*|год[а-яё]*|лет)';

/**
 * Чего в тексте модели не бывает: проценты, цена работ, окупаемость, сроки, обещания результата.
 * Заказчик вправе рассказать, что обновляет цены на сайте, работает в агентстве или разбирает почту неделю:
 * слова о цене, которые есть в его описании, суть брифа может повторить (lenientPrice), цену работ нет.
 */
const FORBIDDEN: [RegExp, string][] = [
  [/%|процент/gi, 'проценты'],
  [/₽|(?<![а-яё])руб[а-яё]*|стоимост[а-яё]*|(?<![а-яё])цен[аеуы]?(?![а-яё])|бюджет[а-яё]*/gi, 'цена и бюджет'],
  [
    /(?:стоимост[а-яё]*|(?<![а-яё])цен[аеуы]?|бюджет[а-яё]*)\s+(?:на\s+)?(?:работ|проект|внедрен|разработ|услуг|решен|запуск)|недорог|дешев|дёшев|ниже рынка/gi,
    'цена работ',
  ],
  [/окуп/gi, 'окупаемость'],
  // Срок это длительность: за месяц, через 2 недели, 10 дней, за две недели
  [
    new RegExp(
      `(?<![а-яё])(?:за|через|в течение)\\s+(?:(?:\\d+|${NUM_WORD}|пару|несколько)\\s*(?:-\\s*\\d+\\s*)?)?${SPAN_LONG}(?![а-яё])` +
        `|(?:\\d+|${NUM_WORD})\\s*(?:-\\s*\\d+\\s*)?${SPAN_SHORT}(?![а-яё])`,
      'gi',
    ),
    'срок',
  ],
  [/срок[а-яё]*\s+(?:работ|внедрен|окупаем|запуск|проект)/gi, 'слова о сроке'],
  [/гарантир|обещ|точно (сократ|увелич|сниз)|в разы/gi, 'обещание результата'],
  [/(?<![а-яё])(ии|агент(?!ств)[а-яё]*|матчинг[а-яё]*|нейросет[а-яё]*)(?![а-яё])/gi, 'слова ИИ, агент, матчинг, нейросеть'],
  [new RegExp(`(?<![а-яё])${NUM_WORD}\\s+(?:тысяч[а-яё]*|миллион[а-яё]*|рубл[а-яё]*)`, 'gi'), 'сумма прописью'],
];
/** Срок и сумму, которые дословно есть во входе, модель вправе повторить: это факты заказчика или команды */
const QUOTE_OK = new Set(['срок', 'сумма прописью']);
const flat = (text: string) => text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');

/** Правила текстов: без кавычек-ёлочек и длинного тире. Правим сами, модель за это не переспрашиваем */
export const plainText = (text: string) =>
  text
    // Диапазон чисел остаётся диапазоном: 5–20 птичников это 5-20, а не 5: 20
    .replace(/(\d)\s*[—–]\s*(?=\d)/g, '$1-')
    .replace(/\s*[—–]\s*/g, ': ')
    .replace(/[«»]/g, '')
    .replace(/:\s*:/g, ':')
    .replace(/\s+/g, ' ')
    .trim();
/**
 * Сумма из входа с рублями (теряем около 120 тысяч рублей в месяц) это факт заказчика, а не цена работ.
 * Её убираем перед проверкой слов, чтобы рубли из входа не отклоняли текст. Числа проверяются отдельно и до этого.
 */
const MONEY = /(\d+(?:[\s\u00a0]\d{3})*(?:[.,]\d+)?)\s*(?:тысяч\S*|тыс\.?|миллион\S*|млн\.?)?\s*(?:рубл\S*|руб\.?|₽)/gi;
export function withoutKnownMoney(text: string, allowed: Set<number>): string {
  return text.replace(MONEY, (whole, raw: string) => (allowed.has(Number(raw.replace(/[\s\u00a0]/g, '').replace(',', '.'))) ? '' : whole));
}

/**
 * skip: правила, которые для этого текста не действуют. Вопросу к команде можно спросить о цене и сроке.
 * source: слова заказчика и поля команд, без названий полей. Срок и сумму прописью оттуда повторять можно, новых называть нельзя.
 */
export function forbiddenIn(text: string, percentOk = false, skip: string[] = [], source = '', lenientPrice = false): string | null {
  const from = flat(source);
  const quoted = (found: string) => {
    const piece = flat(found);
    // теряем 120 тысяч в месяц и теряем 120 тысяч за месяц это один и тот же факт
    return from.includes(piece) || (piece.startsWith('за ') && from.includes(`в ${piece.slice(3)}`));
  };
  const hit = FORBIDDEN.filter(([re, name]) => {
    if ((percentOk && name === 'проценты') || skip.includes(name)) return false;
    const found = text.match(re);
    if (!found) return false;
    if (lenientPrice && name === 'цена и бюджет' && source) {
      // Слово из той же семьи (цена, стоимость, бюджет, рубли) есть в словах заказчика: это его рассказ, а не цена работ
      const said = new Set((source.match(re) ?? []).map((word) => flat(word).slice(0, 3)));
      return !found.every((word) => said.has(flat(word).slice(0, 3)));
    }
    return !(QUOTE_OK.has(name) && from && found.every(quoted));
  }).map(([, name]) => name);
  return hit.length ? `в тексте есть то, что модель не пишет: ${hit.join(', ')}. Убери это` : null;
}

// Слой модели отвечает cache на повтор и не помнит, кто ответил первым. Помним сами по ключу ввода
const answeredBy = new Map<string, V12Provider>();
export function providerOf(raw: string, key: string): V12Provider | null {
  if (raw === 'deepseek' || raw === 'gigachat' || raw === 'yandex') {
    answeredBy.set(key, raw);
    if (answeredBy.size > 1000) answeredBy.delete(answeredBy.keys().next().value as string);
    return raw;
  }
  if (raw === 'cache') return answeredBy.get(key) ?? null;
  return null;
}

function briefLines(brief: MaskedBrief): string {
  return JSON.stringify({
    'описание словами заказчика': brief.text || null,
    отрасль: brief.industry,
    'главная задача': brief.task,
    'следом': brief.also,
    'ответы на вопросы': brief.answers,
    бюджет: brief.budget,
    старт: brief.start,
    компания: { name: brief.company.name, size: brief.company.size, role: brief.company.role, position: brief.company.position },
    'чем занимается компания, с её сайта': brief.company.about,
    'потери в месяц, рублей': brief.loss,
  });
}

// ---------- узел 1: суть брифа, наблюдения и вопросы к командам ----------

/**
 * Схема ответа модели. Пределы списков здесь с запасом: одна длинная строка не должна отклонять весь ответ.
 * Точные пределы (3 строки, 200 и 160 знаков) держит отбор ниже: лишнее молча отбрасывается.
 */
export const BriefSummarySchema = z.object({
  summary: z.string().max(500),
  insights: z.array(z.string().max(400)).max(6).default([]),
  questions: z.array(z.string().max(400)).max(6).default([]),
  /** Постановка для исполнителя: как сейчас, что нужно, по чему поймём, что готово */
  spec: z
    .object({ now: z.string().max(500).default(''), need: z.string().max(500).default(''), done: z.string().max(500).default('') })
    .nullable()
    .optional(),
});

/** Постановка принимается целиком: все три строки на месте, в пределах длины и прошли проверку. Иначе её нет */
function cleanSpec(raw: { now?: string; need?: string; done?: string } | null | undefined, why: (text: string) => string | null): BriefSpec | null {
  if (!raw) return null;
  const line = (text: string | undefined) => {
    const out = plainText(text ?? '');
    const bad = out.length < 12 ? 'строка пустая' : out.length > SPEC_LIMIT ? `строка длиннее ${SPEC_LIMIT} знаков` : why(out);
    // Причина идёт в журнал: по ней видно, какое правило мешает постановке чаще всего
    if (bad) console.warn('[llm]', 'brief_summary', 'spec', bad);
    return bad ? null : out;
  };
  const now = line(raw.now);
  const need = line(raw.need);
  const done = line(raw.done);
  return now && need && done ? { now, need, done } : null;
}

/** Все строки значения, без названий полей */
const stringsOf = (value: unknown, into: string[] = []): string[] => {
  if (typeof value === 'string') into.push(value);
  else if (Array.isArray(value)) for (const item of value) stringsOf(item, into);
  else if (value && typeof value === 'object') for (const item of Object.values(value)) stringsOf(item, into);
  return into;
};

/** Вопрос к команде может касаться цены и срока: эти правила для вопросов не действуют */
const QUESTION_SKIP = ['цена и бюджет', 'цена работ', 'слова о сроке'];

/** Строки списка через plainText. Не прошедшая проверку строка выбрасывается, остальные остаются */
function cleanList(items: string[], max: number, why: (text: string) => string | null): string[] {
  const out: string[] = [];
  for (const item of items) {
    const text = plainText(item);
    if (!text || text.length > max || why(text) || out.includes(text)) continue;
    out.push(text);
    if (out.length >= BRIEF_LIST_LIMITS.items) break;
  }
  return out;
}

export async function briefSummary(input: BriefInput, deps: ModelDeps = {}): Promise<BriefResponse & { attempts: number }> {
  const started = Date.now();
  const brief = maskedBrief(input);
  const user = briefLines(brief);
  const allowed = allowedNumbers(brief);
  // Слова заказчика без названий полей: по ним решаем, повторяет модель его рассказ или называет своё
  const said = stringsOf(brief).join('\n');
  const answer = await generateJson({
    node: 'brief_summary',
    version: PROMPT_VERSION_V12.brief_summary,
    system: BRIEF_SYSTEM,
    user,
    schema: BriefSummarySchema,
    fallback: () => ({ summary: '', insights: [], questions: [], spec: null }),
    maxTokens: 1100,
    // Повтор модели только из-за сути. Наблюдения и вопросы отбираются поштучно после ответа
    check: (data) => {
      const text = plainText(data.summary);
      if (text.length < 40) return 'суть слишком короткая, нужно 2-3 предложения';
      return inventedNumbers(text, allowed) ?? forbiddenIn(withoutKnownMoney(text, allowed), false, [], said, true);
    },
    ...deps,
  });
  const provider = providerOf(answer.provider, `brief\n${user}`);
  const summary = provider ? plainText(answer.data.summary) : '';
  if (!provider || !summary) return { summary: null, insights: [], questions: [], spec: null, provider: 'rules', ms: Date.now() - started, attempts: answer.attempts };
  const insights = cleanList(answer.data.insights ?? [], BRIEF_LIST_LIMITS.insight, (text) => inventedNumbers(text, allowed) ?? forbiddenIn(withoutKnownMoney(text, allowed), false, [], said, true));
  const questions = cleanList(
    answer.data.questions ?? [],
    BRIEF_LIST_LIMITS.question,
    (text) => inventedNumbers(text, allowed) ?? forbiddenIn(text, false, QUESTION_SKIP, said),
  );
  // Постановка читается исполнителем: те же правила, что у сути, слова заказчика о цене повторять можно
  const spec = cleanSpec(answer.data.spec, (text) => inventedNumbers(text, allowed) ?? forbiddenIn(withoutKnownMoney(text, allowed), false, [], said, true));
  return { summary, insights, questions, spec, provider, ms: Date.now() - started, attempts: answer.attempts };
}

// ---------- узел 2: почему подходят эти команды ----------

export const TeamReasonsSchema = z.object({
  pick: z.string().max(60),
  reasons: z.array(z.object({ id: z.string().max(60), reason: z.string().max(200) })).max(6),
});

/**
 * Слова с заглавной буквы не в начале предложения: города, программы, компании.
 * В пояснении к команде они должны встречаться в полях этой команды, иначе модель перенесла факт из брифа заказчика.
 * Обращение на вы с заглавной буквы не считается.
 */
const POLITE = /^(вы|вам|вас|вами|ваш|ваша|ваше|ваши|вашей|вашего|вашему|вашим|ваших|вашу)$/i;
function capitalWords(text: string): { word: string; lead: boolean }[] {
  const out: { word: string; lead: boolean }[] = [];
  const re = /(?<![A-Za-zА-Яа-яЁё0-9])[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё0-9-]*/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const word = match[0];
    if (!/^[A-ZА-ЯЁ]/.test(word) || POLITE.test(word)) continue;
    const before = text.slice(0, match.index).trimEnd();
    out.push({ word, lead: before === '' || /[.!?:]$/.test(before) });
  }
  return out;
}
export const properNames = (text: string): string[] =>
  capitalWords(text)
    .filter((item) => !item.lead)
    .map((item) => item.word);

/** Основа слова без окончания: Анапе и Анапа, Сочи и Сочи, Битрикс24 и Битрикс */
const stemOf = (word: string) => {
  const lower = word.toLowerCase().replace(/ё/g, 'е');
  return lower.length <= 4 ? lower : lower.slice(0, Math.max(4, lower.length - 2));
};

/**
 * Чужие названия в пояснении: те, которых нет в полях команды.
 * Первое слово предложения считается названием, только если это название из брифа заказчика (briefNames, основы слов).
 */
export function foreignNames(reason: string, teamText: string, briefNames: Set<string> = new Set()): string[] {
  const source = teamText.toLowerCase().replace(/ё/g, 'е');
  return capitalWords(reason)
    .filter((item) => !item.lead || briefNames.has(stemOf(item.word)))
    .map((item) => item.word)
    .filter((word) => !source.includes(stemOf(word)));
}

/** Пояснение не говорит, чем команда не подходит: заказчик сравнит команды сам */
const NEGATIVE = /нет опыта|опыта\s+(?:[а-яё-]+\s+){0,6}(?:нет|не видно|не было|не показан[аоы]?)|не показан[аоы]? опыт|не видно опыта|не работал[аио]?(?![а-яё])|не подход|не связан|не относ[ия]тся|отсутству|не достигнут[аоы]?(?![а-яё])|не достиг(?:ла|ли|ло)?(?![а-яё])|не выполнен[аоы]?(?![а-яё])/i;

/**
 * Насколько проекты команды говорят в её пользу, по строке проектов с сайта:
 * такая же задача с достигнутой целью, такая же с частичной, любая достигнутая, любая частичная, ничего.
 */
export function projectRank(project: string | null | undefined): number {
  let best = 0;
  for (const part of (project ?? '').split(' | ')) {
    const same = /такая же задача/i.test(part);
    const full = /цель достигнута(?!\s+частично)/i.test(part);
    const partial = /достигнута частично/i.test(part);
    best = Math.max(best, same && full ? 4 : same && partial ? 3 : full ? 2 : partial ? 1 : 0);
  }
  return best;
}

/**
 * С кого начать. Совет модели остаётся, если у этой команды проекты не слабее, чем у лучшей в списке.
 * Иначе совет переходит к команде с лучшими проектами, при равенстве с большим совпадением: вывод считает код.
 * Команда, которая отстаёт по совпадению от первой больше чем на 15 пунктов, советом не становится: совет получает первая.
 */
export function checkedPick(pick: string | null, candidates: MatchBody['candidates']): string | null {
  if (!pick) return null;
  const rank = new Map(candidates.map((item) => [item.id, projectRank(item.project)]));
  const top = Math.max(...rank.values());
  const byMatch = (a: MatchBody['candidates'][number], b: MatchBody['candidates'][number]) => (b.match ?? -1) - (a.match ?? -1);
  const best = (rank.get(pick) ?? 0) >= top ? pick : (candidates.filter((item) => rank.get(item.id) === top).sort(byMatch)[0]?.id ?? pick);
  // Совет стоит рядом с процентом совпадения: команда, которая отстаёт от первой больше чем на 15 пунктов, советом не становится
  const lead = [...candidates].sort(byMatch)[0];
  const chosen = candidates.find((item) => item.id === best);
  if (lead && chosen && lead.match != null && chosen.match != null && lead.match - chosen.match > 15) return lead.id;
  return best;
}

export async function teamReasons(input: MatchBody, deps: ModelDeps = {}): Promise<MatchResponse & { attempts: number }> {
  const started = Date.now();
  const brief = maskedBrief(input);
  const candidates = input.candidates.map((item) => ({
    id: item.id,
    название: mask(item.name),
    специализация: mask(item.about),
    'проекты команды': mask(item.project),
    'совпадение с брифом, процентов': item.match,
  }));
  const ids = new Set(input.candidates.map((item) => item.id));
  const user = JSON.stringify({ бриф: JSON.parse(briefLines(brief)), 'сколько команд': candidates.length, команды: candidates });
  // Свой процент совпадения модель может повторить, остальные числа только из брифа и полей команд
  const allowed = allowedNumbers([brief, candidates]);
  // Названия, которые вправе стоять в пояснении команды: только из её собственных полей
  const teamText = new Map(input.candidates.map((item) => [item.id, [item.name, item.about, item.project].filter(Boolean).join(' ')]));
  const briefNames = new Set(stringsOf(brief).flatMap(properNames).map(stemOf));
  const said = [...stringsOf(brief), ...teamText.values()].join('\n');
  const foreignIn = (id: string, text: string) => foreignNames(text, teamText.get(id) ?? '', briefNames);
  /** Что не так с пояснением команды: число не из входа, запретная тема, слова о том, чем команда не подходит, или название не из её полей */
  /** Пояснение говорит про несколько проектов с достигнутой целью, а в полях команды есть проект, где цель достигнута не полностью */
  const overclaim = (id: string, text: string) =>
    /цел[ьи]\s+достигнут[аы]/i.test(text) &&
    /(?:\d+|два|три|четыре|все|оба)\s+(?:[а-яё]+\s+)?проект/i.test(text) &&
    /частично|не достигнут|не достигл/i.test(teamText.get(id) ?? '');
  const badReason = (id: string, text: string): string | null => {
    const foreign = foreignIn(id, text);
    return (
      inventedNumbers(text, allowed) ??
      forbiddenIn(text, true, [], said) ??
      (NEGATIVE.test(text) ? 'пояснение говорит, чего у команды нет или что у неё не получилось. Напиши, что из её опыта ближе всего к делу заказчика' : null) ??
      (overclaim(id, text) ? 'пояснение говорит, что цель достигнута во всех проектах, а в полях команды есть проект, где цель достигнута частично. Назови один проект, который ближе всего к делу заказчика' : null) ??
      (foreign.length
        ? `в пояснении ${foreign.join(', ')}, а в полях этой команды этого нет. Не переноси города, программы и названия из брифа заказчика в опыт команды`
        : null)
    );
  };
  // Плохое пояснение отклоняет ответ один раз: модель получает причину и попытку исправиться.
  // На повторе ответ принимается, плохие пояснения выбрасываются ниже, остальные остаются
  let rejected = 0;
  const answer = await generateJson({
    node: 'team_reasons',
    version: PROMPT_VERSION_V12.team_reasons,
    system: MATCH_SYSTEM,
    user,
    schema: TeamReasonsSchema,
    fallback: () => ({ pick: '', reasons: [] }),
    maxTokens: 700,
    check: (data) => {
      const known = data.reasons.filter((item) => ids.has(item.id));
      if (known.length === 0) return 'нет пояснений ни для одной команды из списка';
      if (data.pick && !ids.has(data.pick)) return `pick ${data.pick} не из списка`;
      const bad = known
        .map((item) => ({ id: item.id, why: badReason(item.id, plainText(item.reason)) }))
        .filter((item) => item.why != null);
      if (bad.length === 0) return null;
      if (rejected++ > 0 && bad.length < known.length) return null;
      return `команда ${bad[0].id}: ${bad[0].why}`;
    },
    ...deps,
  });
  const provider = providerOf(answer.provider, `match\n${user}`);
  if (!provider) return { pick: null, reasons: {}, provider: 'rules', ms: Date.now() - started, attempts: answer.attempts };
  const reasons: Record<string, string> = {};
  for (const item of answer.data.reasons) {
    const text = plainText(item.reason);
    if (ids.has(item.id) && text && !reasons[item.id] && badReason(item.id, text) == null) reasons[item.id] = text;
  }
  const pick = checkedPick(ids.has(answer.data.pick) ? answer.data.pick : null, input.candidates);
  return { pick, reasons, provider, ms: Date.now() - started, attempts: answer.attempts };
}
