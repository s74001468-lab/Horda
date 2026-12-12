import { NextResponse } from 'next/server';
import { LeadBodySchema, V12_LIMITS } from '@/contracts/v12';
import { bad, guarded, readJson, visitorId } from '@/server/visitor';
import { withStore } from '@/store/v12';

/** Заявка на разбор с инженером. Событие engineer_lead сервер пишет сам */
export async function POST(request: Request) {
  return guarded(async () => {
    const id = await visitorId();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = LeadBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Нужны имя до 80 знаков и телефон от 5 до 30 знаков');
    await withStore(async (store) => {
      await store.addLead(id, body.data);
      await store.addEvent(id, 'engineer_lead', null);
    });
    return NextResponse.json({ ok: true });
  });
}
