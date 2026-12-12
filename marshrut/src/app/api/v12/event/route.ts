import { NextResponse } from 'next/server';
import { EventBodySchema, V12_LIMITS } from '@/contracts/v12';
import { bad, guarded, readJson, visitorId } from '@/server/visitor';
import { withStore } from '@/store/v12';

/** Шаг воронки. Один тип от одного посетителя пишется не чаще раза в 30 секунд, повтор тоже отвечает ok */
export async function POST(request: Request) {
  return guarded(async () => {
    const id = await visitorId();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = EventBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Неизвестное событие');
    await withStore((store) => store.addEvent(id, body.data.type, body.data.industry));
    return NextResponse.json({ ok: true });
  });
}
