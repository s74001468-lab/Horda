import { NextResponse } from 'next/server';
import { ParseBodySchema, V12_LIMITS } from '@/contracts/v12';
import { seed } from '@/seed';
import { takeModelSlot } from '@/server/session';
import { bad, guarded, readJson, shownProvider, visitor } from '@/server/visitor';
import { parseText } from '@/services/v12';

/**
 * Разбор свободного описания задачи. Первой идёт модель через слой src/llm: отрасль, ниша и задачи словами заказчика (cards).
 * При отказе или без ключей разбор по словарю, cards пустые и сайт показывает свои карточки.
 * Дневной лимит посетителя исчерпан: модель не вызывается, ответ по словарю.
 */
export async function POST(request: Request) {
  return guarded(async () => {
    const { id, fresh } = await visitor();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = ParseBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Опишите задачу текстом до 2000 знаков');
    const slot = takeModelSlot(`v12:${id}`, 2);
    if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);
    let calls = 0;
    try {
      const result = await parseText(body.data, seed.solutions, seed.industries, {
        providers: slot.allowModel && !fresh ? undefined : [],
        signal: request.signal,
      });
      calls = result.attempts;
      const { tasks, systems, city, industry, loss, cards, niche, off, provider, ms } = result;
      return NextResponse.json({ tasks, systems, city, industry, loss, cards, niche, off, provider: shownProvider(provider), ms });
    } finally {
      slot.release(calls);
    }
  });
}
