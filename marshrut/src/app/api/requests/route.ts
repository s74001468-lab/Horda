import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { QUALITY_MIN_TO_SEND, REQUEST_STATE_LABELS } from '@/contracts';
import { seed } from '@/seed';
import { bad, currentSession, trackEvent } from '@/server/session';
import { openRequest } from '@/services/request';
import { findInn } from '@/core/inn';
import { maskPersonal } from '@/core/mask';
import { agreedTarget } from '@/core/request';
import { cardView, effectFor, mainSolution, matchesForTask } from '@/services/task';
import { createRequest, getTask, listRequests, passportsFor, putTask } from '@/store';

const BodySchema = z.object({
  task_id: z.string().max(60),
  performer_id: z.string().max(60),
  /** Как заказчик представился исполнителю: название компании или ИНН. Необязательно */
  company: z.string().max(200).optional(),
});

/**
 * Название компании или ИНН. ИНН с верными контрольными цифрами это реквизит, под маску он не попадает.
 * Всё остальное проходит ту же маску, что и тексты: телефон или почта в этом поле до принятия предложения не откроются.
 */
function companyLabel(raw: string): string {
  const plain = raw.replace(/<[^>]*>/g, ' ');
  const inn = findInn(plain);
  const kept = inn ? plain.replace(inn, ' ИННМЕТКА ') : plain;
  return maskPersonal(kept)
    .text.replace('ИННМЕТКА', inn ?? '')
    .replace(/[^\p{L}\d\s"'.,№[\]-]/gu, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,])/g, '$1')
    .trim()
    .slice(0, 80);
}

/**
 * Заказчик отправляет ТЗ исполнителю из подбора: это и есть заказ в воронке.
 * Отправить можно только готовое ТЗ и только тому, кто стоит в подборе: проверка надёжности не обходится запросом.
 * Повторная отправка тому же исполнителю возвращает ту же заявку.
 */
export async function POST(request: Request) {
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return bad('Неверные данные заявки');
  let task = getTask(body.data.task_id);
  if (!task) return bad('ТЗ не найдено', 404);

  const session = await currentSession();
  // Событие пишется по нажатию, до проверок: человек, получивший отказ, исполнителя уже выбрал и входит в замер
  trackEvent(session, 'performer_selected', task.industry_id);

  const view = cardView(task, seed.solutions);
  if (view.verdict !== 'ready') {
    return bad(
      view.quality_score < QUALITY_MIN_TO_SEND
        ? `ТЗ пока не готово: закрыто ${view.quality_score} из 6 пунктов, нужно не меньше ${QUALITY_MIN_TO_SEND}. Допишите недостающее на экране ТЗ`
        : 'ТЗ пока не готово: в нём нет ни масштаба в цифрах, ни показателя. Допишите их на экране ТЗ',
    );
  }
  const match = matchesForTask(task, seed.performers, passportsFor(session.id)).find((item) => item.performer_id === body.data.performer_id);
  if (!match) return bad('Этого исполнителя нет в подборе под ваше ТЗ');

  const all = listRequests({ taskId: task.id });
  if (all.some((item) => item.state === 'accepted' || item.state === 'done')) {
    return bad('По этому ТЗ предложение уже принято. Для новой задачи соберите новое ТЗ', 409);
  }
  // Заявка, закрытая отказом, новой не мешает: заказчик отозвал её, поправил ТЗ и отправляет снова
  const existing = all.find((item) => item.performer_id === match.performer_id && item.state !== 'declined');
  if (existing) return NextResponse.json({ request: existing });
  // Исполнителю важно знать, кто заказчик: название или ИНН уходит в заявку вместе с ТЗ
  const company = body.data.company ? companyLabel(body.data.company) : '';
  if (company.length >= 2 && company !== task.company_label) task = putTask({ ...task, company_label: company });
  return NextResponse.json({ request: createRequest(openRequest(task, match, { id: randomUUID(), session_id: session.id })) });
}

/** Заявки по одному ТЗ: заказчик видит, кому отправил и кто ответил */
export async function GET(request: Request) {
  const taskId = new URL(request.url).searchParams.get('task_id');
  if (!taskId) return bad('Нужен task_id');
  const task = getTask(taskId);
  const solution = task ? mainSolution(task.facts, seed.solutions) : null;
  return NextResponse.json({
    requests: listRequests({ taskId }).map((item) => {
      // Окупаемость предложения: цена исполнителя против эффекта при цели, за которую он берётся
      const effect = task && solution && item.offer ? effectFor(task, solution, agreedTarget(item, task), item.offer.price_rub) : null;
      return {
        id: item.id,
        performer_id: item.performer_id,
        state: item.state,
        state_label: REQUEST_STATE_LABELS[item.state],
        offer: item.offer
          ? { price_rub: item.offer.price_rub, weeks: item.offer.weeks, effect_month_rub: effect?.month_rub ?? null, payback_months: effect?.payback_months ?? null }
          : null,
      };
    }),
  });
}
