import { z } from 'zod';
import {
  QUESTION_LIMITS,
  type BaseQuestion,
  type QuestionKey,
  type QuestionsBody,
  type QuestionsResponse,
  type V12Question,
} from '../contracts/v12';
import { maskPersonal } from '../core/mask';
import { generateJson } from '../llm';
import { inventedNumbers, type ModelDeps } from './diagnostic';
import { PROMPT_VERSION_V12, allowedNumbers, forbiddenIn, plainText, providerOf } from './v12-brief';
import { QUESTIONS_SYSTEM, QUESTION_PURPOSE } from './v12-prompts';

/**
 * Узел niche_questions для /api/v12/questions: три вопроса под отрасль и слова заказчика.
 * Сайт присылает типовые вопросы своего банка: цель каждого сохраняется, слова и варианты модель берёт из дела заказчика.
 * Варианты это предположения, из которых человек выбирает сам, поэтому числа допустимы только в диапазонах объёма.
 * Вопрос, не прошедший проверку, выбрасывается: для него сайт оставляет вопрос банка. Без модели список пустой.
 */

export const NicheQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        key: z.string().max(20),
        h: z.string().max(300),
        mark: z.string().max(200).nullable().optional(),
        lab: z.string().max(200).nullable().optional(),
        hint: z.string().max(400).nullable().optional(),
        options: z.array(z.string().max(300)).max(10).default([]),
        picked: z.array(z.string().max(300)).max(10).nullable().optional(),
      }),
    )
    .max(6)
    .default([]),
});
type RawQuestion = z.infer<typeof NicheQuestionsSchema>['questions'][number];

const mask = (text: string | null | undefined) => (text ? maskPersonal(text).text : '');
const flat = (text: string) => text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const noEnd = (text: string) => text.replace(/[.;,:\s]+$/, '');
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Для вопросов не действуют: проценты, слова заказчика о цене, длительности и суммы прописью. Цена и срок работ запрещены всегда */
const QUESTION_SKIP = ['цена и бюджет', 'срок', 'сумма прописью'];
const OTHER = /^(друг(ое|ой|ая)|свой вариант|иное|прочее)(?![а-яё])/i;
const UNKNOWN = /не (считал|знаю|знаем|мерил|замерял)|затрудн/i;

/** Один вопрос после проверки или причина отказа */
/** Основы значимых слов: слова от пяти букв, первые пять */
const stemsOf = (text: string) => new Set((flat(text).match(/[а-яa-z0-9]{5,}/g) ?? []).map((word) => word.slice(0, 5)));
/** Короткие названия из варианта: 1С, CRM, Excel. Их тоже ищем в словах заказчика */
const namesOf = (text: string) => (text.match(/[A-Za-z0-9]*[A-ZА-ЯЁ0-9][A-Za-zА-Яа-яЁё0-9]*/g) ?? []).map((word) => flat(word)).filter((word) => word.length >= 2 && /[a-z0-9]/.test(word));

/**
 * Вариант можно отметить заранее, только если заказчик сам сказал об этом в описании:
 * в описании есть название из варианта (1С, Excel) или не меньше половины его значимых слов.
 * Подпись задачи и её вторую строку писала модель, по ним не отмечаем.
 */
/** Разговорные названия программ: человек пишет в ватсапе, вариант ответа называется WhatsApp */
const SPOKEN: [RegExp, string][] = [
  [/(?<![а-я])в[ао]т?[сц]ап[а-я]*/g, 'whatsapp'],
  [/(?<![а-я])телеграм[а-я]*|(?<![а-я])телег[аеу](?![а-я])/g, 'telegram'],
  [/(?<![а-я])эксел[а-я]*/g, 'excel'],
  [/(?<![а-я])вайбер[а-я]*/g, 'viber'],
  [/(?<![а-я])(?:по телефону|звон(?:ят|ит|ок|ки|ками)|звонк[а-я]*)(?![а-я])/g, ' звонки телефон '],
];
const spoken = (text: string) => SPOKEN.reduce((acc, [re, name]) => acc.replace(re, ` ${name} `), text);

export function saidByCustomer(option: string, text: string): boolean {
  const source = spoken(flat(text));
  const named = namesOf(option).some((name) => new RegExp(`(?<![а-яa-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![а-яa-z0-9])`).test(source));
  if (named) return true;
  const words = stemsOf(source);
  const own = [...stemsOf(option)];
  return own.length > 0 && own.filter((stem) => words.has(stem)).length * 2 >= own.length;
}

/** text: описание словами заказчика. said: всё, что известно о задаче, вместе с подписями модели */
export function cleanQuestion(raw: RawQuestion, base: BaseQuestion, said: string, text = said): { question: V12Question | null; why: string | null } {
  const fail = (why: string) => ({ question: null, why: `${base.key}: ${why}` });
  const textNumbers = allowedNumbers([said, base.h]);

  let h = noEnd(plainText(raw.h)).replace(/\?+$/, '').trim();
  if (h.length < 8) return fail('нет текста вопроса');
  h = `${upperFirst(h)}?`;
  if (h.length > QUESTION_LIMITS.h) return fail(`вопрос длиннее ${QUESTION_LIMITS.h} знаков`);

  const hintText = noEnd(plainText(raw.hint ?? ''));
  const hint = hintText && hintText.length <= QUESTION_LIMITS.hint ? hintText : null;
  const labText = upperFirst(noEnd(plainText(raw.lab ?? '')));
  const lab = labText.length >= 3 && labText.length <= QUESTION_LIMITS.lab ? labText : base.lab || 'Ответ';

  const head = [h, hint ?? '', lab].join('. ');
  const headBad = inventedNumbers(head, textNumbers) ?? forbiddenIn(head, true, QUESTION_SKIP, said);
  if (headBad) return fail(headBad);

  // Варианты: без повторов и без Другого. В вопросе с выбором нескольких числа только из описания и типового вопроса
  const optionNumbers = base.type === 'single' ? null : allowedNumbers([said, base.o]);
  const options: string[] = [];
  for (const item of raw.options) {
    const text = upperFirst(noEnd(plainText(item)));
    if (text.length < 2 || text.length > QUESTION_LIMITS.option || OTHER.test(text)) continue;
    if (options.some((seen) => flat(seen) === flat(text))) continue;
    if (forbiddenIn(text, true, QUESTION_SKIP, said) || (optionNumbers && inventedNumbers(text, optionNumbers))) continue;
    options.push(text);
    if (options.length >= QUESTION_LIMITS.options) break;
  }
  // У вопроса про объём всегда есть выход для того, кто не считал
  if (base.type === 'single' && options.length === QUESTION_LIMITS.minOptions && !options.some((item) => UNKNOWN.test(item))) options.push('Не считали');
  if (options.length < QUESTION_LIMITS.minOptions) return fail(`годных вариантов меньше ${QUESTION_LIMITS.minOptions}`);

  // Выделение только как подстрока вопроса, в написании самого вопроса
  const markRaw = noEnd(plainText(raw.mark ?? '')).replace(/\?+$/, '').trim();
  const at = markRaw.length >= 2 ? flat(h).indexOf(flat(markRaw)) : -1;
  const mark = at >= 0 && flat(h).length === h.length ? h.slice(at, at + markRaw.length) : null;

  // Заранее отмечаем только в вопросе о том, как устроено сейчас: это факт из описания. Результат заказчик выбирает сам
  let picked =
    base.type === 'multi' && base.key === 'scope'
      ? options.filter((item) => (raw.picked ?? []).some((value) => flat(noEnd(plainText(value))) === flat(item)) && saidByCustomer(item, text))
      : [];
  // Отмечено всё: это уже не вопрос, а подпись
  if (picked.length === options.length) picked = [];

  return { question: { key: base.key, h, mark, lab, hint, o: options, picked }, why: null };
}

/** Все вопросы ответа после проверки: по одному на ключ из запроса, в порядке запроса */
export function cleanQuestions(raw: RawQuestion[], base: BaseQuestion[], said: string, text = said): { questions: V12Question[]; why: string | null } {
  const questions: V12Question[] = [];
  let why: string | null = null;
  const seen = new Set<QuestionKey>();
  for (const item of base) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    const answer = raw.find((question) => question.key.trim() === item.key);
    if (!answer) {
      why ??= `нет вопроса с key ${item.key}`;
      continue;
    }
    const result = cleanQuestion(answer, item, said, text);
    if (result.question) questions.push(result.question);
    else why ??= result.why;
  }
  return { questions, why };
}

export async function nicheQuestions(input: QuestionsBody, deps: ModelDeps = {}): Promise<QuestionsResponse & { attempts: number }> {
  const started = Date.now();
  const text = mask(input.text);
  const base = input.base.map((item) => ({ ...item, h: mask(item.h), lab: mask(item.lab), o: item.o.map((option) => mask(option)) }));
  const facts = { text, industry: mask(input.industry) || null, niche: mask(input.niche) || null, task: mask(input.task), sub: mask(input.sub) || null };
  const user = JSON.stringify({
    'описание словами заказчика': facts.text || null,
    отрасль: facts.industry,
    'чем занимается компания': facts.niche,
    'главная задача': facts.task,
    'что будет сделано': facts.sub,
    'типовые вопросы': base.map((item) => ({
      key: item.key,
      'цель вопроса': QUESTION_PURPOSE[item.key],
      'типовой вопрос': item.h,
      'подпись в брифе': item.lab || null,
      'сколько вариантов можно выбрать': item.type === 'multi' ? 'несколько' : 'один',
      'типовые варианты': item.o,
    })),
  });
  // Слова заказчика без названий полей: по ним решаем, повторяет ли модель его рассказ
  const said = [facts.text, facts.industry, facts.niche, facts.task, facts.sub].filter(Boolean).join('\n');
  // Первый ответ должен быть полным. На повторе принимается и неполный: для остальных вопросов сайт оставит свой банк
  let rejected = 0;
  const answer = await generateJson({
    node: 'niche_questions',
    version: PROMPT_VERSION_V12.niche_questions,
    system: QUESTIONS_SYSTEM,
    user,
    schema: NicheQuestionsSchema,
    fallback: () => ({ questions: [] }),
    maxTokens: 1000,
    check: (data) => {
      const { questions, why } = cleanQuestions(data.questions, base, said, facts.text);
      if (questions.length === base.length) return null;
      if (rejected++ > 0 && questions.length > 0) return null;
      return why ?? 'нужны все вопросы из входа';
    },
    ...deps,
  });
  const provider = providerOf(answer.provider, `questions\n${user}`);
  if (!provider) return { questions: [], provider: 'rules', ms: Date.now() - started, attempts: answer.attempts };
  return { questions: cleanQuestions(answer.data.questions, base, said, facts.text).questions, provider, ms: Date.now() - started, attempts: answer.attempts };
}
