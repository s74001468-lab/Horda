import { NextResponse } from 'next/server';
import { RequestBodySchema, V12_LIMITS } from '@/contracts/v12';
import { bad, guarded, readJson, visitor, visitorId } from '@/server/visitor';
import { withStore } from '@/store/v12';

/** Запрос посетителя: снимок сайта как есть. Один посетитель, один запрос */
export async function PUT(request: Request) {
  return guarded(async () => {
    // Без куки посетителя не пишем: иначе каждый такой запрос создавал бы нового посетителя в базе
    const { id, fresh } = await visitor();
    if (fresh) return bad('Обновите страницу и повторите', 403);
    // Запас на обёртку { "snapshot": ... }
    const raw = await readJson(request, V12_LIMITS.snapshotBytes + 64);
    if (!raw.ok) return raw.response;
    const body = RequestBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Нужен объект snapshot');
    await withStore((store) => store.putRequest(id, body.data.snapshot));
    return NextResponse.json({ ok: true });
  });
}

/** Начать заново: стирает сохранённый запрос */
export async function DELETE() {
  return guarded(async () => {
    const id = await visitorId();
    await withStore((store) => store.deleteRequest(id));
    return NextResponse.json({ ok: true });
  });
}
