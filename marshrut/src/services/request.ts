import {
  OfferTextSchema,
  type Industry,
  type Match,
  type OfferText,
  type Passport,
  type Performer,
  type Request,
  type Solution,
  type TaskCard,
} from '../contracts';
import { passportFromRequest } from '../core/request';
import { generateJson } from '../llm';
import { inventedNumbers, numbersIn, type ModelDeps } from './diagnostic';
import { mainSolution } from './task';

/**
 * Заявка исполнителю и его отклик. Третий узел модели: черновик текста отклика.
 * Цену и срок модель не называет: их вписывает исполнитель, и без одобрения человеком отклик заказчику не уходит.
 */

export const OFFER_PROMPT_VERSION = 'v1';

/** Заявка: заказчик отправил ТЗ одному исполнителю из подбора */
export function openRequest(
  task: TaskCard,
  match: Pick<Match, 'performer_id' | 'mentor_id'>,
  ids: { id: string; session_id: string; created_at?: string },
): Request {
  return {
    id: ids.id,
    created_at: ids.created_at ?? new Date().toISOString(),
    session_id: ids.session_id,
    task_id: task.id,
    performer_id: match.performer_id,
    mentor_id: match.mentor_id,
    state: 'sent',
    offer: null,
    result: null,
    events: [],
  };
}

export function templateOfferText(task: TaskCard, performer: Performer, solution: Solution): OfferText {
  return {
    summary: `Возьмём задачу: ${solution.title.toLowerCase()}. ${solution.result}.`,
    needs_from_client: [
      'человек, который ответит на вопросы по процессу',
      task.facts.systems.length > 0 ? `доступ на чтение к системам: ${task.facts.systems.join(', ')}` : 'список систем, где лежат данные',
      task.kpi.baseline == null ? `замер показателя: ${task.kpi.metric.toLowerCase()}` : 'выгрузка данных за последний месяц',
    ].join('; '),
    tech_line: performer.stack.slice(0, 4).join(', '),
  };
}

export interface OfferTextResult {
  text: OfferText;
  drafted_by: string;
  attempts: number;
}

/**
 * Черновик отклика от модели. Модель получает ТЗ и профиль исполнителя и чисел добавлять не вправе:
 * если в тексте есть число, которого не было на входе, весь текст заменяется шаблоном.
 */
export async function draftOfferText(
  task: TaskCard,
  performer: Performer,
  catalog: Solution[],
  deps: ModelDeps = {},
): Promise<OfferTextResult> {
  const solution = mainSolution(task.facts, catalog);
  const template = templateOfferText(task, performer, solution);
  const given = {
    task_title: task.title,
    task_summary: task.summary,
    goal: task.kpi_wording,
    systems: task.facts.systems.join(', '),
    solution: solution.title,
    performer: performer.name,
    performer_about: performer.about,
    performer_stack: performer.stack.join(', '),
  };
  const allowed = new Set<number>();
  for (const value of Object.values(given)) for (const item of numbersIn(value)) allowed.add(item);
  const answer = await generateJson({
    node: 'offer_text',
    version: OFFER_PROMPT_VERSION,
    system: [
      'Ты помогаешь ИТ-исполнителю ответить на ТЗ заказчика. Отвечаешь только JSON по схеме.',
      'Пиши на языке результата для руководителя компании, без рекламных слов и без названий технологий в первых двух полях.',
      'Цену и срок не называй: их впишет исполнитель. Новых чисел не добавляй.',
      'tech_line собери только из стека исполнителя.',
    ].join('\n'),
    user: JSON.stringify(given),
    schema: OfferTextSchema,
    fallback: () => template,
    maxTokens: 400,
    check: (data) => inventedNumbers(`${data.summary} ${data.needs_from_client} ${data.tech_line}`, allowed),
    ...deps,
  });
  return { text: answer.data, drafted_by: answer.provider, attempts: answer.attempts };
}

/** Запись в портфолио из закрытой заявки: обезличенный заказчик, признак повторного проекта */
export function passportForRequest(
  request: Request,
  task: TaskCard,
  industries: Industry[],
  existing: Passport[],
  id: string,
): Passport | null {
  const industry = industries.find((item) => item.id === task.industry_id);
  const clientId = `session:${task.session_id}`;
  return passportFromRequest(request, task, {
    id,
    client_id: clientId,
    client_public: `${industry?.name ?? 'Компания'}, Краснодарский край`,
    repeat: existing.some((passport) => passport.performer_id === request.performer_id && passport.client_id === clientId),
  });
}
