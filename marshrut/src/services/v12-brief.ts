import { z } from 'zod';
import { BRIEF_LIST_LIMITS, type BriefInput, type BriefResponse, type MatchBody, type MatchResponse, type V12Provider } from '../contracts/v12';
import { maskPersonal } from '../core/mask';
import { generateJson } from '../llm';
import { inventedNumbers, numbersIn, type ModelDeps } from './diagnostic';
import { BRIEF_SYSTEM, MATCH_SYSTEM } from './v12-prompts';

/**
 * Два узла модели для сайта версии 12: суть брифа (/api/v12/brief) и пояснения к командам (/api/v12/match).
 * Модель пишет только слова. Числа, которых не было на входе, цена, срок, проценты и обещания результата отклоняет check.
 * Без модели, при отказе или непрошедшей проверке ответ пустой: сайт оставляет свой текст.
 */

export const PROMPT_VERSION_V12 = { brief_summary: 'v3', team_reasons: 'v4' } as const;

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

/** Чего в тексте модели не бывает: проценты, деньги, окупаемость, сроки работ, обещания результата */
const FORBIDDEN: [RegExp, string][] = [
  [/%|процент/i, 'проценты'],
  [/₽|(?<![а-яё])руб|стоимост|(?<![а-яё])цен[аеуы]?(?![а-яё])|бюджет/i, 'цена и бюджет'],
  [/окуп/i, 'окупаемость'],
  [/недел|срок\S* (работ|внедрен|окупаем|запуск|проект)|за (месяц|полгода|квартал|год|\d+\s*(дн|день|месяц|год|лет|рабоч))/i, 'срок'],
  [/гарантир|обещ|точно (сократ|увелич|сниз)|в разы/i, 'обещание результата'],
  [/(?<![а-яё])(ии|агент\S*|матчинг\S*|нейросет\S*)(?![а-яё])/i, 'слова ИИ, агент, матчинг, нейросеть'],
];

/** Правила текстов: без кавычек-ёлочек и длинного тире. Правим сами, модель за это не переспрашиваем */
export const plainText = (text: string) =>
  text.replace(/\s*[—–]\s*/g, ': ').replace(/[«»]/g, '').replace(/:\s*:/g, ':').replace(/\s+/g, ' ').trim();
/**
 * Сумма из входа с рублями (теряем около 120 тысяч рублей в месяц) это факт заказчика, а не цена работ.
 * Её убираем перед проверкой слов, чтобы рубли из входа не отклоняли текст. Числа проверяются отдельно и до этого.
 */
const MONEY = /(\d+(?:[\s\u00a0]\d{3})*(?:[.,]\d+)?)\s*(?:тысяч\S*|тыс\.?|миллион\S*|млн\.?)?\s*(?:рубл\S*|руб\.?|₽)/gi;
export function withoutKnownMoney(text: string, allowed: Set<number>): string {
  return text.replace(MONEY, (whole, raw: string) => (allowed.has(Number(raw.replace(/[\s\u00a0]/g, '').replace(',', '.'))) ? '' : whole));
}

/** skip: правила, которые для этого текста не действуют. Вопросу к команде можно спросить о цене и сроке */
export function forbiddenIn(text: string, percentOk = false, skip: string[] = []): string | null {
  const hit = FORBIDDEN.filter(([re, name]) => !(percentOk && name === 'проценты') && !skip.includes(name) && re.test(text)).map(([, name]) => name);
  return hit.length ? `в тексте есть то, что модель не пишет: ${hit.join(', ')}. Убери это` : null;
}

// Слой модели отвечает cache на повтор и не помнит, кто ответил первым. Помним сами по ключу ввода
const answeredBy = new Map<string, V12Provider>();
function providerOf(raw: string, key: string): V12Provider | null {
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
    компания: brief.company,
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
});

/** Вопрос к команде может касаться цены и срока: эти правила для вопросов не действуют */
const QUESTION_SKIP = ['цена и бюджет', 'срок'];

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
  const answer = await generateJson({
    node: 'brief_summary',
    version: PROMPT_VERSION_V12.brief_summary,
    system: BRIEF_SYSTEM,
    user,
    schema: BriefSummarySchema,
    fallback: () => ({ summary: '', insights: [], questions: [] }),
    maxTokens: 800,
    // Повтор модели только из-за сути. Наблюдения и вопросы отбираются поштучно после ответа
    check: (data) => {
      const text = plainText(data.summary);
      if (text.length < 40) return 'суть слишком короткая, нужно 2-3 предложения';
      return inventedNumbers(text, allowed) ?? forbiddenIn(withoutKnownMoney(text, allowed));
    },
    ...deps,
  });
  const provider = providerOf(answer.provider, `brief\n${user}`);
  const summary = provider ? plainText(answer.data.summary) : '';
  if (!provider || !summary) return { summary: null, insights: [], questions: [], provider: 'rules', ms: Date.now() - started, attempts: answer.attempts };
  const insights = cleanList(answer.data.insights ?? [], BRIEF_LIST_LIMITS.insight, (text) => inventedNumbers(text, allowed) ?? forbiddenIn(withoutKnownMoney(text, allowed)));
  const questions = cleanList(
    answer.data.questions ?? [],
    BRIEF_LIST_LIMITS.question,
    (text) => inventedNumbers(text, allowed) ?? forbiddenIn(text, false, QUESTION_SKIP),
  );
  return { summary, insights, questions, provider, ms: Date.now() - started, attempts: answer.attempts };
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
export function properNames(text: string): string[] {
  const out: string[] = [];
  const re = /(?<![A-Za-zА-Яа-яЁё0-9])[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё0-9-]*/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const word = match[0];
    if (!/^[A-ZА-ЯЁ]/.test(word) || POLITE.test(word)) continue;
    const before = text.slice(0, match.index).trimEnd();
    if (before === '' || /[.!?]$/.test(before)) continue;
    out.push(word);
  }
  return out;
}

/** Основа слова без окончания: Анапе и Анапа, Сочи и Сочи, Битрикс24 и Битрикс */
const stemOf = (word: string) => {
  const lower = word.toLowerCase().replace(/ё/g, 'е');
  return lower.length <= 4 ? lower : lower.slice(0, Math.max(4, lower.length - 2));
};

/** Чужие названия в пояснении: те, которых нет в полях команды */
export function foreignNames(reason: string, teamText: string): string[] {
  const source = teamText.toLowerCase().replace(/ё/g, 'е');
  return properNames(reason).filter((word) => !source.includes(stemOf(word)));
}

export async function teamReasons(input: MatchBody, deps: ModelDeps = {}): Promise<MatchResponse & { attempts: number }> {
  const started = Date.now();
  const brief = maskedBrief(input);
  const candidates = input.candidates.map((item) => ({
    id: item.id,
    название: mask(item.name),
    специализация: mask(item.about),
    'похожий проект': mask(item.project),
    'совпадение с брифом, процентов': item.match,
  }));
  const ids = new Set(input.candidates.map((item) => item.id));
  const user = JSON.stringify({ бриф: JSON.parse(briefLines(brief)), 'сколько команд': candidates.length, команды: candidates });
  // Свой процент совпадения модель может повторить, остальные числа только из брифа и полей команд
  const allowed = allowedNumbers([brief, candidates]);
  // Названия, которые вправе стоять в пояснении команды: только из её собственных полей
  const teamText = new Map(input.candidates.map((item) => [item.id, [item.name, item.about, item.project].filter(Boolean).join(' ')]));
  const foreignIn = (id: string, text: string) => foreignNames(text, teamText.get(id) ?? '');
  /** Что не так с пояснением команды: число не из входа, запретная тема или название не из её полей */
  const badReason = (id: string, text: string): string | null => {
    const foreign = foreignIn(id, text);
    return (
      inventedNumbers(text, allowed) ??
      forbiddenIn(text, true) ??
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
  const pick = ids.has(answer.data.pick) ? answer.data.pick : null;
  return { pick, reasons, provider, ms: Date.now() - started, attempts: answer.attempts };
}
