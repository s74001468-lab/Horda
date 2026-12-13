import { NextResponse } from 'next/server';
import { MatchBodySchema, V12_LIMITS } from '@/contracts/v12';
import { takeModelSlot } from '@/server/session';
import { bad, guarded, readJson, shownProvider, visitor } from '@/server/visitor';
import { teamReasons } from '@/services/v12-brief';

/**
 * Почему заказчику подходят эти команды и с какой начать. Модель видит только то, что сайт уже показывает о команде.
 * Без модели, при отказе и при исчерпанном дневном лимите ответ pick: null, reasons: {}.
 */
export async function POST(request: Request) {
  return guarded(async () => {
    const { id, fresh } = await visitor();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = MatchBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Нужны бриф и от одной до шести команд');
    const slot = takeModelSlot(`v12:${id}`, 2);
    if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);
    let calls = 0;
    try {
      const result = await teamReasons(body.data, {
        providers: slot.allowModel && !fresh ? undefined : [],
        signal: request.signal,
      });
      calls = result.attempts;
      const { pick, reasons, provider, ms } = result;
      return NextResponse.json({ pick, reasons, provider: shownProvider(provider), ms });
    } finally {
      slot.release(calls);
    }
  });
}
