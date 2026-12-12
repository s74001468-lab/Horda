import { NextResponse } from 'next/server';
import { BriefBodySchema, V12_LIMITS } from '@/contracts/v12';
import { takeModelSlot } from '@/server/session';
import { bad, guarded, readJson, visitorId } from '@/server/visitor';
import { briefSummary } from '@/services/v12-brief';

/**
 * Суть брифа словами модели. Без модели, при отказе, при непрошедшей проверке и при исчерпанном дневном лимите
 * ответ summary: null, provider: rules, и сайт оставляет свой текст.
 */
export async function POST(request: Request) {
  return guarded(async () => {
    const id = await visitorId();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = BriefBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Нужны главная задача и поля брифа в пределах длины');
    const slot = takeModelSlot(`v12:${id}`);
    if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);
    let calls = 0;
    try {
      const result = await briefSummary(body.data, { providers: slot.allowModel ? undefined : [] });
      calls = result.attempts;
      const { summary, provider, ms } = result;
      return NextResponse.json({ summary, provider, ms });
    } finally {
      slot.release(calls);
    }
  });
}
