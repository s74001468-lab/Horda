import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { REQUEST_STATE_LABELS, type Offer, type RequestResult } from '@/contracts';
import { findInn } from '@/core/inn';
import { maskPersonal } from '@/core/mask';
import { reliabilityLines } from '@/core/matching';
import { kpiAchievement, passportsOf, reputationLine, reputationOf } from '@/core/reputation';
import { PARTIAL_FROM, RequestError, agreedTarget, availableActions, transition } from '@/core/request';
import { seed } from '@/seed';
import { bad, trackEvent } from '@/server/session';
import { passportForRequest, templateOfferText } from '@/services/request';
import { cardView, effectFor, mainSolution } from '@/services/task';
import { addPassport, getRequest, getSession, getTask, listRequests, passportsFor, updateRequest } from '@/store';

type Context = { params: Promise<{ id: string }> };

const clean = (text: string, limit: number) => maskPersonal(text.trim().slice(0, limit * 4)).text.slice(0, limit);

/**
 * Заявка открывается по ссылке без входа: её видят заказчик и исполнитель.
 * Исполнитель получает ТЗ целиком, оценку его полноты и шаблон отклика.
 */
export async function GET(_request: Request, { params }: Context) {
  const request = getRequest((await params).id);
  if (!request) return bad('Заявка не найдена. Возможно, демо-данные были сброшены', 404);
  const task = getTask(request.task_id);
  const performer = seed.performers.find((item) => item.id === request.performer_id);
  if (!task || !performer) return bad('Заявка устарела', 404);
  const mentor = request.mentor_id ? (seed.performers.find((item) => item.id === request.mentor_id) ?? null) : null;
  const responsible = mentor ?? performer;
  const passports = passportsFor(request.session_id);
  return NextResponse.json({
    request,
    state_label: REQUEST_STATE_LABELS[request.state],
    task,
    view: cardView(task, seed.solutions),
    performer: {
      id: performer.id,
      name: mentor ? `${performer.name} + ${mentor.name}` : performer.name,
      about: performer.about,
      stack: responsible.stack,
      reliability: responsible.reliability ? reliabilityLines(responsible.reliability) : [],
      reputation_line: reputationLine(reputationOf(passportsOf(responsible.id, passports))),
    },
    offer_template: templateOfferText(task, performer, mainSolution(task.facts, seed.solutions)),
    // Цель, по которой посчитается итог: из отклика исполнителя, а пока его нет, из ТЗ
    agreed_target: agreedTarget(request, task),
    // Проверка заказчика: ИНН в названии прошёл контрольные цифры. Существование компании в бою подтверждают реестры
    customer_inn_valid: findInn(task.company_label ?? '') != null,
    // Что даёт предложение деньгами и временем и за сколько оно окупается по цене исполнителя
    offer_effect: request.offer ? effectFor(task, mainSolution(task.facts, seed.solutions), agreedTarget(request, task), request.offer.price_rub) : null,
    // Эффект по факту: по цифре, которую заказчик вписал после работ
    fact_effect:
      request.result?.kpi_fact != null && task.kpi.baseline != null
        ? effectFor(task, mainSolution(task.facts, seed.solutions), request.result.kpi_fact, request.offer?.price_rub ?? null)
        : null,
    actions: { customer: availableActions(request, 'customer'), performer: availableActions(request, 'performer') },
  });
}

const BodySchema = z.object({
  action: z.enum(['offer', 'decline', 'accept', 'complete']),
  actor: z.enum(['customer', 'performer']),
  offer: z
    .object({
      price_rub: z.number().int().positive().max(10_000_000_000),
      weeks: z.number().int().positive().max(520),
      kpi_target: z.number().nonnegative().max(1_000_000_000).nullable().optional(),
      summary: z.string().min(5).max(6000),
      needs_from_client: z.string().max(6000).default(''),
      tech_line: z.string().max(1000).default(''),
      drafted_by: z.string().max(40).default('человек'),
    })
    .optional(),
  result: z
    .object({
      kpi_fact: z.number().nonnegative().max(1_000_000_000).nullable().default(null),
      // Без цифры исход называет сам заказчик: по умолчанию площадка успех не ставит
      outcome: z.enum(['full', 'partial', 'missed']).optional(),
      note: z.string().max(500).nullable().default(null),
    })
    .optional(),
});

/**
 * Действие по заявке: отклик или отказ исполнителя, приём предложения или подтверждение итога заказчиком.
 * Денег в цепочке нет: после приёма стороны получают контакты и заключают договор напрямую.
 * Итог с цифрой становится записью в портфолио исполнителя, исход по цифре считает код.
 */
export async function POST(httpRequest: Request, { params }: Context) {
  const request = getRequest((await params).id);
  if (!request) return bad('Заявка не найдена', 404);
  const task = getTask(request.task_id);
  if (!task) return bad('Заявка устарела', 404);
  const body = BodySchema.safeParse(await httpRequest.json().catch(() => null));
  if (!body.success) {
    // Причину называем по первому полю с ошибкой, а не одной фразой на все случаи
    const field = String(body.error.issues[0]?.path.at(-1) ?? '');
    const reasons: Record<string, string> = {
      price_rub: 'Цена нужна целым числом рублей, только цифры',
      weeks: 'Срок нужен целым числом недель',
      kpi_target: 'Цель по показателю нужна числом',
      summary: 'Текст о том, как решите задачу: от 5 до 6000 знаков',
      needs_from_client: 'Текст для заказчика слишком длинный',
      tech_line: 'Строка о технологиях слишком длинная',
      kpi_fact: 'Значение показателя нужно числом не меньше нуля',
      outcome: 'Выберите оценку результата',
    };
    return bad(reasons[field] ?? 'Проверьте поля запроса');
  }
  const { action, actor } = body.data;

  let offer: Offer | undefined;
  if (action === 'offer' && body.data.offer) {
    const draft = body.data.offer;
    const { baseline, direction } = task.kpi;
    const target = draft.kpi_target ?? null;
    // Своя цель исполнителя обязана быть лучше текущего значения: иначе это не цель
    if (target != null && baseline != null && (direction === 'decrease' ? target >= baseline : target <= baseline)) {
      return bad('Цель должна быть лучше текущего значения показателя');
    }
    offer = {
      price_rub: draft.price_rub,
      weeks: draft.weeks,
      kpi_target: target,
      text: {
        summary: clean(draft.summary, 600),
        needs_from_client: clean(draft.needs_from_client, 600),
        tech_line: clean(draft.tech_line, 200),
      },
      drafted_by: draft.drafted_by,
    };
  }

  let result: RequestResult | undefined;
  if (action === 'complete') {
    const given = body.data.result ?? { kpi_fact: null, outcome: undefined, note: null };
    const { baseline, direction } = task.kpi;
    // Судим по цели, которую исполнитель назвал в принятом предложении. Промолчал: по цели из ТЗ
    const target = agreedTarget(request, task);
    const counted = given.kpi_fact != null && baseline != null && target != null;
    if (!counted && !given.outcome) return bad('Впишите значение показателя числом или выберите оценку результата');
    // Есть цифра до и цифра после: исход считает код. Нет цифр: остаётся оценка заказчика, в портфолио она не идёт
    const outcome = counted
      ? (() => {
          const share = kpiAchievement({ direction, baseline: baseline as number, target: target as number, fact: given.kpi_fact as number });
          return share >= 1 ? ('full' as const) : share >= PARTIAL_FROM ? ('partial' as const) : ('missed' as const);
        })()
      : (given.outcome as 'full' | 'partial' | 'missed');
    result = { outcome, kpi_fact: given.kpi_fact, note: given.note ? clean(given.note, 300) : null };
  }

  let next;
  try {
    next = transition(request, action, actor, { offer, result });
  } catch (error) {
    if (error instanceof RequestError) return bad(error.message, error.code === 'missing_data' ? 400 : 409);
    throw error;
  }
  if (!updateRequest(next, request.state)) return bad('Заявка уже изменилась. Обновите страницу', 409);

  // Шаги воронки принадлежат заказчику: событие пишется на его сессию, кто бы ни нажал кнопку
  const owner = getSession(request.session_id);
  if (owner) {
    if (action === 'offer') trackEvent(owner, 'offer_received', task.industry_id);
    if (action === 'accept') trackEvent(owner, 'contact_exchanged', task.industry_id);
    if (action === 'complete') trackEvent(owner, 'result_confirmed', task.industry_id);
  }

  // Заказчик выбрал одного: остальным исполнителям по этому ТЗ уходит отказ, двух принятых предложений не бывает
  if (action === 'accept') {
    for (const other of listRequests({ taskId: task.id })) {
      if (other.id === next.id || (other.state !== 'sent' && other.state !== 'offered')) continue;
      updateRequest(transition(other, 'decline', 'customer', { note: 'Заказчик принял другое предложение' }), other.state);
    }
  }

  let passport = null;
  if (action === 'complete') {
    passport = passportForRequest(next, task, seed.industries, passportsFor(request.session_id), randomUUID());
    if (passport) addPassport(passport);
  }
  return NextResponse.json({ request: next, state_label: REQUEST_STATE_LABELS[next.state], passport });
}
