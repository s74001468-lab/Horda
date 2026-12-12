import { NextResponse } from 'next/server';
import { seed } from '@/seed';
import { bad, currentSession, takeModelSlot } from '@/server/session';
import { draftOfferText } from '@/services/request';
import { getRequest, getTask } from '@/store';

type Context = { params: Promise<{ id: string }> };

/**
 * Третий вызов модели в пути: черновик текста отклика для исполнителя.
 * Цену и срок модель не называет, отклик уходит заказчику только после правки и нажатия человеком.
 * Модель недоступна или лимит исчерпан: возвращается шаблон, экран это показывает.
 */
export async function POST(_request: Request, { params }: Context) {
  const request = getRequest((await params).id);
  if (!request) return bad('Заявка не найдена', 404);
  const task = getTask(request.task_id);
  const performer = seed.performers.find((item) => item.id === request.performer_id);
  if (!task || !performer) return bad('Заявка устарела', 404);

  const session = await currentSession();
  const slot = takeModelSlot(session.id);
  if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);
  let calls = 0;
  try {
    const draft = await draftOfferText(task, performer, seed.solutions, { providers: slot.allowModel ? undefined : [] });
    calls = draft.attempts;
    return NextResponse.json({ text: draft.text, drafted_by: draft.drafted_by });
  } finally {
    slot.release(calls);
  }
}
