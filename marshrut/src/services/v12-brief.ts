import { z } from 'zod';
import type { BriefInput, BriefResponse, MatchBody, MatchResponse, V12Provider } from '../contracts/v12';
import { maskPersonal } from '../core/mask';
import { generateJson } from '../llm';
import { inventedNumbers, numbersIn, type ModelDeps } from './diagnostic';

/**
 * Два узла модели для сайта версии 12: суть брифа (/api/v12/brief) и пояснения к командам (/api/v12/match).
 * Модель пишет только слова. Числа, которых не было на входе, цена, срок, проценты и обещания результата отклоняет check.
 * Без модели, при отказе или непрошедшей проверке ответ пустой: сайт оставляет свой текст.
 */

export const PROMPT_VERSION_V12 = { brief_summary: 'v1', team_reasons: 'v2' } as const;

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
  [/недел|срок\S* (работ|внедрен|окупаем|запуск|проект)|за (месяц|полгода|год|\d)/i, 'срок'],
  [/гарантир|обещ|точно (сократ|увелич|сниз)|в разы/i, 'обещание результата'],
  [/(?<![а-яё])(ии|агент\S*|матчинг\S*|нейросет\S*)(?![а-яё])/i, 'слова ИИ, агент, матчинг, нейросеть'],
];

/** Правила текстов: без кавычек-ёлочек и длинного тире. Правим сами, модель за это не переспрашиваем */
export const plainText = (text: string) =>
  text.replace(/\s*[—–]\s*/g, ': ').replace(/[«»]/g, '').replace(/:\s*:/g, ':').replace(/\s+/g, ' ').trim();
export function forbiddenIn(text: string, percentOk = false): string | null {
  const hit = FORBIDDEN.filter(([re, name]) => !(percentOk && name === 'проценты') && re.test(text)).map(([, name]) => name);
  return hit.length ? `в тексте есть то, что модель не пишет: ${hit.join(', ')}. Убери это` : null;
}

// Слой модели отвечает cache на повтор и не помнит, кто ответил первым. Помним сами по ключу ввода
const answeredBy = new Map<string, V12Provider>();
function providerOf(raw: string, key: string): V12Provider | null {
  if (raw === 'gigachat' || raw === 'yandex') {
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

// ---------- узел 1: суть брифа ----------

export const BriefSummarySchema = z.object({ summary: z.string().max(500) });

export const BRIEF_SYSTEM = [
  'Ты пишешь раздел Суть в брифе, который руководитель компании отправит ИТ-исполнителям. Отвечаешь только JSON по схеме.',
  'Пиши 2-3 предложения от первого лица заказчика (мы, у нас, нам нужно): что сейчас болит и что нужно получить. До 450 знаков.',
  'Язык живой и простой, без канцелярита. Без слов ИИ, нейросеть, агент, автоматизация, цифровизация. Без кавычек-ёлочек и длинного тире.',
  'Используй только факты из входа. Не называй цену, бюджет, срок, окупаемость, проценты и любые числа, которых нет во входе.',
  'Не обещай результат и не придумывай подробностей, которых нет во входе. Названия программ и город можно упомянуть, если они есть во входе.',
].join('\n');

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
    fallback: () => ({ summary: '' }),
    maxTokens: 400,
    check: (data) => {
      const text = plainText(data.summary);
      if (text.length < 40) return 'суть слишком короткая, нужно 2-3 предложения';
      return inventedNumbers(text, allowed) ?? forbiddenIn(text);
    },
    ...deps,
  });
  const provider = providerOf(answer.provider, `brief\n${user}`);
  const summary = provider ? plainText(answer.data.summary) : '';
  return {
    summary: provider && summary ? summary : null,
    provider: provider && summary ? provider : 'rules',
    ms: Date.now() - started,
    attempts: answer.attempts,
  };
}

// ---------- узел 2: почему подходят эти команды ----------

export const TeamReasonsSchema = z.object({
  pick: z.string().max(60),
  reasons: z.array(z.object({ id: z.string().max(60), reason: z.string().max(200) })).max(6),
});

export const MATCH_SYSTEM = [
  'Ты помогаешь руководителю компании выбрать ИТ-команду под его бриф. Отвечаешь только JSON по схеме.',
  'В reasons дай ровно по одному элементу на каждую команду из списка, никого не пропускай. Для каждой команды напиши одно предложение до 180 знаков: почему она подходит именно под эту задачу. Обращайся к заказчику на вы.',
  'Опирайся только на поля команды из входа: специализация, похожий проект, совпадение с брифом. Не придумывай фактов о команде.',
  'Не называй цену, бюджет, срок, окупаемость и числа, которых нет во входе. Процент совпадения можно не упоминать. Не обещай результат.',
  'Без слов ИИ, нейросеть, агент, матчинг. Без кавычек-ёлочек и длинного тире.',
  'В pick укажи id команды, с которой заказчику лучше начать. id бери только из списка.',
].join('\n');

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
      for (const item of known) {
        const text = plainText(item.reason);
        const why = inventedNumbers(text, allowed) ?? forbiddenIn(text, true);
        if (why) return `команда ${item.id}: ${why}`;
      }
      return null;
    },
    ...deps,
  });
  const provider = providerOf(answer.provider, `match\n${user}`);
  if (!provider) return { pick: null, reasons: {}, provider: 'rules', ms: Date.now() - started, attempts: answer.attempts };
  const reasons: Record<string, string> = {};
  for (const item of answer.data.reasons) {
    const text = plainText(item.reason);
    if (ids.has(item.id) && text && !reasons[item.id]) reasons[item.id] = text;
  }
  const pick = ids.has(answer.data.pick) ? answer.data.pick : null;
  return { pick, reasons, provider, ms: Date.now() - started, attempts: answer.attempts };
}
