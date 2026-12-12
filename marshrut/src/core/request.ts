import type {
  Actor,
  Offer,
  Passport,
  Request,
  RequestAction,
  RequestResult,
  RequestState,
  TaskCard,
} from '../contracts';
import { kpiAchievement } from './reputation';

/**
 * Заявка: ТЗ ушло исполнителю, исполнитель ответил предложением, заказчик принял или отказал.
 * Денег в этой цепочке нет. Эксперт отрасли сказал прямо: хранение денег это дело банка.
 * Стороны получают контакты друг друга и заключают договор напрямую, площадка сводит и проверяет.
 * Чистые функции: состояние меняется только через transition.
 */

/** С какой доли достижения цели результат считается частичным */
export const PARTIAL_FROM = 0.7;

export class RequestError extends Error {
  constructor(
    public code: 'wrong_state' | 'wrong_actor' | 'missing_data',
    message: string,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}

export const RULES: Record<RequestAction, { from: RequestState[]; to: RequestState; actors: Actor[] }> = {
  /** Исполнитель прочитал ТЗ и назвал цену, срок и подход */
  offer: { from: ['sent'], to: 'offered', actors: ['performer'] },
  /** Отказаться может любая сторона, пока предложение не принято */
  decline: { from: ['sent', 'offered'], to: 'declined', actors: ['performer', 'customer'] },
  /** Заказчик принял предложение: стороны получают контакты */
  accept: { from: ['offered'], to: 'accepted', actors: ['customer'] },
  /** Заказчик подтвердил итог работы */
  complete: { from: ['accepted'], to: 'done', actors: ['customer'] },
};

export interface TransitionPayload {
  offer?: Offer;
  result?: RequestResult;
  note?: string;
}

export function transition(
  request: Request,
  action: RequestAction,
  actor: Actor,
  payload: TransitionPayload = {},
  now: Date = new Date(),
): Request {
  const rule = RULES[action];
  if (!rule.from.includes(request.state)) {
    throw new RequestError('wrong_state', `Действие ${action} недоступно в состоянии ${request.state}`);
  }
  if (!rule.actors.includes(actor)) {
    throw new RequestError('wrong_actor', `Действие ${action} не может выполнить ${actor}`);
  }

  const next: Request = { ...request, events: [...request.events] };
  if (action === 'offer') {
    const offer = payload.offer;
    if (!offer || !(offer.price_rub > 0) || !(offer.weeks > 0)) {
      throw new RequestError('missing_data', 'В предложении нужны цена и срок: их называет исполнитель');
    }
    next.offer = offer;
  }
  if (action === 'complete') {
    if (!payload.result) throw new RequestError('missing_data', 'Чтобы закрыть заявку, отметьте итог работы');
    next.result = payload.result;
  }

  next.state = rule.to;
  next.events.push({
    action,
    from: request.state,
    to: rule.to,
    actor,
    at: now.toISOString(),
    note: payload.note ?? null,
  });
  return next;
}

export const availableActions = (request: Request, actor: Actor): RequestAction[] =>
  (Object.keys(RULES) as RequestAction[]).filter(
    (action) => RULES[action].from.includes(request.state) && RULES[action].actors.includes(actor),
  );

/**
 * Цель, по которой судят результат. Исполнитель вправе назвать в отклике свою: заказчик принимает её вместе с ценой.
 * Если исполнитель промолчал, действует цель из ТЗ.
 */
export const agreedTarget = (request: Pick<Request, 'offer'>, task: Pick<TaskCard, 'kpi'>): number | null =>
  request.offer?.kpi_target ?? task.kpi.target;

export const isFinal = (request: Request): boolean => request.state === 'done' || request.state === 'declined';

export interface PassportContext {
  id: string;
  client_id: string;
  client_public: string;
  repeat: boolean;
  confirmed_at?: string;
}

/**
 * Запись в портфолио из закрытой заявки. Появляется, только когда у ТЗ была цифра сейчас и заказчик назвал цифру после:
 * итог без цифры в счёт исполнителя не идёт.
 * Исход считает код по доле достижения цели, принятой в предложении: полностью, частично (от 70%) или мимо.
 */
export function passportFromRequest(request: Request, task: TaskCard, ctx: PassportContext): Passport | null {
  if (request.state !== 'done' || !request.result || !request.offer) return null;
  const { baseline } = task.kpi;
  const target = agreedTarget(request, task);
  const fact = request.result.kpi_fact;
  if (baseline == null || target == null || fact == null) return null;

  const achievement = kpiAchievement({ direction: task.kpi.direction, baseline, target, fact });
  return {
    id: ctx.id,
    request_id: request.id,
    session_id: request.session_id,
    performer_id: request.performer_id,
    mentor_id: request.mentor_id,
    client_id: ctx.client_id,
    client_public: ctx.client_public,
    client_name: null,
    client_consent: false,
    industry_id: task.industry_id,
    solution_id: task.facts.solution_ids[0],
    task_title: task.title,
    kpi: { metric: task.kpi.metric, unit: task.kpi.unit, direction: task.kpi.direction, baseline, target, fact },
    outcome: achievement >= 1 ? 'full' : achievement >= PARTIAL_FROM ? 'partial' : 'missed',
    sum_rub: request.offer.price_rub,
    days: request.offer.weeks * 7,
    confirmed_at: ctx.confirmed_at ?? new Date().toISOString(),
    repeat: ctx.repeat,
    origin: 'platform',
  };
}
