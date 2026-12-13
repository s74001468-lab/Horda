import { NextResponse } from 'next/server';
import { QuestionsBodySchema, V12_LIMITS } from '@/contracts/v12';
import { takeModelSlot } from '@/server/session';
import { bad, guarded, readJson, shownProvider, visitor } from '@/server/visitor';
import { nicheQuestions } from '@/services/v12-questions';

/**
 * Три вопроса под отрасль и слова заказчика. Сайт присылает типовые вопросы своего банка, модель переписывает их под дело заказчика.
 * Без модели, при отказе, при непрошедшей проверке и при исчерпанном дневном лимите ответ questions: [], provider: rules,
 * и сайт задаёт вопросы своего банка.
 */
export async function POST(request: Request) {
  return guarded(async () => {
    const { id, fresh } = await visitor();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = QuestionsBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Нужны главная задача и типовые вопросы в пределах длины');
    const slot = takeModelSlot(`v12:${id}`, 2);
    if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);
    let calls = 0;
    try {
      const result = await nicheQuestions(body.data, {
        providers: slot.allowModel && !fresh ? undefined : [],
        signal: request.signal,
      });
      calls = result.attempts;
      const { questions, provider, ms } = result;
      return NextResponse.json({ questions, provider: shownProvider(provider), ms });
    } finally {
      slot.release(calls);
    }
  });
}
