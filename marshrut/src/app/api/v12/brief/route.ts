import { NextResponse } from 'next/server';
import { BriefBodySchema, V12_LIMITS } from '@/contracts/v12';
import { takeModelSlot } from '@/server/session';
import { bad, guarded, readJson, shownProvider, visitor } from '@/server/visitor';
import { briefSummary } from '@/services/v12-brief';

/**
 * Суть брифа словами модели, постановка для исполнителя, наблюдения про компанию и вопросы к командам. Без модели, при отказе,
 * при непрошедшей проверке и при исчерпанном дневном лимите ответ summary: null, spec: null, insights и questions пустые,
 * provider: rules, и сайт оставляет свой текст.
 */
export async function POST(request: Request) {
  return guarded(async () => {
    const { id, fresh } = await visitor();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = BriefBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Нужны главная задача и поля брифа в пределах длины');
    const slot = takeModelSlot(`v12:${id}`, 2);
    if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);
    let calls = 0;
    try {
      const result = await briefSummary(body.data, {
        providers: slot.allowModel && !fresh ? undefined : [],
        signal: request.signal,
      });
      calls = result.attempts;
      const { summary, insights, questions, spec, provider, ms } = result;
      return NextResponse.json({ summary, insights, questions, spec, provider: shownProvider(provider), ms });
    } finally {
      slot.release(calls);
    }
  });
}
